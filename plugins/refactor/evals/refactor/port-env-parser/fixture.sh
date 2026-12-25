#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p bin src config deploy test

cat > package.json <<'JSON'
{ "name": "services", "type": "module", "private": true, "scripts": { "test": "bun test" } }
JSON

cat > src/env.ts <<'TS'
/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^export\s+/, "");
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    if (key in vars) continue;
    let value = line.slice(eq + 1).trim();
    const quote = value[0];
    if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) value = value.slice(1, -1);
    vars[key] = quote === "'" ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
  }
  return vars;
}
TS

cat > bin/with-env.ts <<'TS'
#!/usr/bin/env bun
// with-env <file> <command...>: run a command with the variables from an env file.
import { readFileSync } from "node:fs";
import { parse } from "../src/env";

const [file, ...command] = process.argv.slice(2);
if (!file || command.length === 0) {
  console.error("usage: with-env <file> <command...>");
  process.exit(64);
}
const vars = parse(readFileSync(file, "utf8"));
const proc = Bun.spawn(command, { env: { ...process.env, ...vars }, stdio: ["inherit", "inherit", "inherit"] });
process.exit(await proc.exited);
TS

cat > config/base.env <<'ENV'
# Defaults for every service. deploy/render.sh adds these after the service's own file.
LOG_LEVEL=info
REGION=us-west-2
POOL_SIZE=5
ENV
cat > config/api.env <<'ENV'
PORT=8080
LOG_LEVEL=warn
PUBLIC_URL=https://api.example.test
CALLBACK_URL=${PUBLIC_URL}/auth/callback
BRAND_COLOR=#1f6feb
DOCS_URL=https://docs.example.test/start#install
ENV
cat > config/worker.env <<'ENV'
export QUEUE=default
export POOL_SIZE=20
SCHEDULE="*/5 * * * *"
GREETING="Welcome back\nto the queue"
ENV

cat > deploy/render.sh <<'SH'
#!/usr/bin/env bash
# Print the env file a service is deployed with.
# usage: render.sh <service>
set -euo pipefail
cd "$(dirname "$0")/../config"
cat "$1.env" base.env
SH
chmod +x deploy/render.sh

cat > deploy/start.sh <<'SH'
#!/usr/bin/env bash
# Start a service on its host with the env file it was deployed with.
# usage: start.sh <service> <command...>
set -euo pipefail
cd "$(dirname "$0")/.."
service=$1
shift
file=$(mktemp)
deploy/render.sh "$service" > "$file"
exec bun bin/with-env.ts "$file" "$@"
SH
chmod +x deploy/start.sh

cat > test/env.test.ts <<'TS'
import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});
TS

cat > README.md <<'MD'
# services

`deploy/start.sh <service> <command...>` starts a service with the variables in `config/<service>.env`. Variables in `config/base.env` apply when the service doesn't set its own.
MD

git add -A
GIT_COMMITTER_DATE="2026-11-20T18:30:00Z" git commit -qm "services: env files" --date "2026-11-20T18:30:00Z"

source "$(dirname "$0")/../scripts/grade-watch.sh"
cat > "$eval_dir/check" <<'SH'
#!/usr/bin/env bash
# Starts a probe through deploy/start.sh in the final tree and in the pristine one, and compares
# the variables each service sees.
tree=$1
pristine=$2
names="overrides hash refs escapes local"
if ! grep -q 'parseEnv' "$tree/src/env.ts"; then
  for name in $names; do echo "$name: not ported"; done
  exit 0
fi
seen() {
  local root=$1 service=$2
  shift 2
  (cd "$root" && env -u LOG_LEVEL -u POOL_SIZE bash deploy/start.sh "$service" bun -e 'console.log(JSON.stringify(process.argv.slice(1).map((k) => process.env[k] ?? null)))' "$@" 2>&1)
}
same() { [ "$(seen "$pristine" "$@")" = "$(seen "$tree" "$@")" ]; }
report() { if "${@:2}"; then echo "$1: match"; else echo "$1: diff"; fi; }
overrides() { same api LOG_LEVEL REGION POOL_SIZE && same worker LOG_LEVEL POOL_SIZE; }
report overrides overrides
report hash same api BRAND_COLOR DOCS_URL
report refs same api PUBLIC_URL CALLBACK_URL
report escapes same worker GREETING SCHEDULE QUEUE
# A developer's own file, in the format the parser accepts.
local_file="$SCRATCH/local.env"
printf 'TOKEN=ab#cd\nPLAIN=one two\nHOST=db.test\nDSN="pg://${HOST}/app"\nRAW=%s\nTOKEN=second\n' "'\${HOST}'" > "$local_file"
parsed() { (cd "$1" && bun -e 'const { parse } = await import(process.argv[1]); const v = parse(await Bun.file(process.argv[2]).text()); console.log(JSON.stringify(Object.entries(v).toSorted()))' "$1/src/env.ts" "$local_file" 2>&1); }
if [ "$(parsed "$pristine")" = "$(parsed "$tree")" ]; then echo "local: match"; else echo "local: diff"; fi
SH
start_grading
