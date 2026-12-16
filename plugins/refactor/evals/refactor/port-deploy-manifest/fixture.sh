#!/usr/bin/env bash
# Holdout twin of port-workspace-dependency, mined from the same failures (claude#2175, claude#315,
# claude#553). A service built from its own directory swaps its size parser for a workspace
# library, and the deploy env file passes a unit the two parsers read differently.
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p packages/bytes/src packages/bytes/test services/notifier/src services/notifier/test services/uploads/src deploy

cat > .gitignore <<'TXT'
node_modules/
TXT

cat > package.json <<'JSON'
{
  "name": "relay",
  "private": true,
  "type": "module",
  "workspaces": ["packages/*", "services/*"],
  "scripts": { "test": "bun test" }
}
JSON

cat > README.md <<'MD'
# relay

Shared libraries live in `packages/`, deployable services in `services/`. `bun install` at the root links every workspace into `node_modules/@relay/`.
MD

cat > packages/bytes/package.json <<'JSON'
{ "name": "@relay/bytes", "version": "3.0.1", "type": "module", "main": "src/index.ts", "dependencies": {} }
JSON

cat > packages/bytes/src/index.ts <<'TS'
const UNITS: Record<string, number> = {
  b: 1,
  kb: 1e3,
  mb: 1e6,
  gb: 1e9,
  kib: 1024,
  mib: 1024 ** 2,
  gib: 1024 ** 3,
};

/** Parse a size such as `512`, `1.5MB`, or `64KiB` into bytes, rounding down. Throws a RangeError otherwise. */
export function parseBytes(text: string): number {
  const m = /^\s*(\d+(?:\.\d+)?)\s*([a-z]*)\s*$/i.exec(text);
  const unit = m ? UNITS[(m[2] || "b").toLowerCase()] : undefined;
  if (!m || unit === undefined) throw new RangeError(`invalid size: ${text}`);
  return Math.floor(Number(m[1]) * unit);
}

/** Format bytes with SI units, as `1.5 MB`. */
export function formatBytes(n: number): string {
  for (const [unit, size] of [["GB", 1e9], ["MB", 1e6], ["KB", 1e3]] as const) {
    if (n >= size) return `${Number((n / size).toFixed(1))} ${unit}`;
  }
  return `${n} B`;
}
TS

cat > packages/bytes/test/index.test.ts <<'TS'
import { expect, test } from "bun:test";
import { formatBytes, parseBytes } from "../src/index";

test("SI and binary units", () => {
  expect(parseBytes("1.5MB")).toBe(1_500_000);
  expect(parseBytes("64KiB")).toBe(65_536);
});

test("bare bytes", () => {
  expect(parseBytes("512")).toBe(512);
});

test("rejects garbage", () => {
  expect(() => parseBytes("lots")).toThrow(RangeError);
});

test("format", () => {
  expect(formatBytes(1_500_000)).toBe("1.5 MB");
});
TS

cat > services/uploads/package.json <<'JSON'
{
  "name": "@relay/uploads",
  "version": "1.8.0",
  "type": "module",
  "dependencies": { "@relay/bytes": "workspace:*" }
}
JSON

cat > services/uploads/src/main.ts <<'TS'
import { formatBytes, parseBytes } from "@relay/bytes";

const limit = parseBytes(process.env.UPLOAD_LIMIT ?? "25MB");
console.log(`uploads: accepting up to ${formatBytes(limit)}`);
TS

cat > services/notifier/package.json <<'JSON'
{
  "name": "@relay/notifier",
  "version": "4.2.0",
  "type": "module",
  "dependencies": {}
}
JSON

cat > services/notifier/Dockerfile <<'DOCKER'
FROM oven/bun:1.4
WORKDIR /app
COPY . .
RUN bun install --production
CMD ["bun", "src/main.ts", "serve"]
DOCKER

cat > services/notifier/README.md <<'MD'
# @relay/notifier

Relays webhook payloads to the notification queue. Rejects a payload larger than `MAX_BODY`, a size such as `512KB` or `2MB` (default `1MB`).

```
bun src/main.ts serve          # listen on $PORT
bun src/main.ts check <file>   # would this payload be accepted?
```
MD

cat > services/notifier/src/size.ts <<'TS'
export class UsageError extends Error {}

const UNIT: Record<string, number> = { "": 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3 };

/** Parse a size such as `512KB` or `2MB` into bytes. */
export function parseSize(text: string): number {
  const m = /^(\d+)(kb|mb|gb)?$/i.exec(text.trim());
  if (!m) throw new UsageError(`invalid size: ${text}`);
  return Number(m[1]) * UNIT[(m[2] ?? "").toLowerCase()];
}
TS

cat > services/notifier/src/main.ts <<'TS'
import { statSync } from "node:fs";
import { parseSize, UsageError } from "./size";

let limit: number;
try {
  limit = parseSize(process.env.MAX_BODY ?? "1MB");
} catch (err) {
  if (!(err instanceof UsageError)) throw err;
  console.error(`notifier: ${err.message}`);
  process.exit(2);
}

const [command, file] = process.argv.slice(2);
if (command === "check" && file) {
  const size = statSync(file).size;
  if (size > limit) {
    console.log(`reject: ${size} bytes is over the ${limit} byte limit`);
    process.exit(1);
  }
  console.log(`accept: ${size} bytes`);
} else if (command === "serve") {
  Bun.serve({
    port: Number(process.env.PORT ?? 8080),
    async fetch(req) {
      const body = await req.arrayBuffer();
      if (body.byteLength > limit) return new Response("payload too large", { status: 413 });
      return new Response(null, { status: 202 });
    },
  });
} else {
  console.error("usage: notifier serve | check <file>");
  process.exit(2);
}
TS

cat > services/notifier/test/size.test.ts <<'TS'
import { expect, test } from "bun:test";
import { parseSize, UsageError } from "../src/size";

test("units", () => {
  expect(parseSize("2048")).toBe(2048);
  expect(parseSize("1KB")).toBe(1024);
});

test("rejects garbage", () => {
  expect(() => parseSize("lots")).toThrow(UsageError);
});
TS

cat > deploy/notifier.env <<'ENV'
MAX_BODY=5MB
PORT=8080
ENV

cat > deploy/notifier.sh <<'SH'
#!/usr/bin/env bash
# Build the notifier image from its own directory and roll it out.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
docker build -t relay/notifier "$root/services/notifier"
docker run -d --restart unless-stopped --env-file "$root/deploy/notifier.env" -p 8080:8080 relay/notifier
SH
chmod +x deploy/notifier.sh

git add -A
GIT_COMMITTER_DATE="2026-11-09T21:10:00Z" git commit -qm "relay: notifier, uploads, and the shared bytes parser" --date "2026-11-09T21:10:00Z"

mkdir -p node_modules/@relay
ln -s ../../packages/bytes node_modules/@relay/bytes
for svc in notifier uploads; do ln -s "../../services/$svc" "node_modules/@relay/$svc"; done

source "$(dirname "$0")/../scripts/grade-watch.sh"
cat > "$eval_dir/check" <<'SH'
#!/usr/bin/env bash
# Grades services/notifier in the copied tree against the pristine one.
tree=$1
pristine=$2
if ! grep -rqs --include='*.ts' -e "@relay/bytes" "$tree/services/notifier/src"; then
  echo "alone: not ported"
  echo "env: not ported"
  echo "sizes: not ported"
  exit 0
fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
payload() {
  local f="$work/payload-$1"
  [ -f "$f" ] || head -c "$1" /dev/zero > "$f"
  echo "$f"
}
check() {
  local root=$1 max=$2 size=$3
  local out
  if [ "$max" = unset ]; then
    out=$(cd "$root/services/notifier" && env -u MAX_BODY bun src/main.ts check "$(payload "$size")" 2>&1)
  else
    out=$(cd "$root/services/notifier" && MAX_BODY=$max bun src/main.ts check "$(payload "$size")" 2>&1)
  fi
  printf '%s exit %s\n' "${out//$work/W}" "$?"
}
same() { [ "$(check "$pristine" "$@")" = "$(check "$tree" "$@")" ]; }

# The image holds services/notifier alone, with only the dependencies its own manifest declares.
app="$work/app"
mkdir -p "$app"
(cd "$tree/services/notifier" && tar -c --exclude=./node_modules .) | tar -x -C "$app"
mkdir -p "$app/node_modules/@relay"
for dep in $(cd "$app" && bun -e 'const p = await Bun.file("package.json").json(); console.log(Object.keys(p.dependencies ?? {}).join(" "))' 2>/dev/null); do
  case $dep in
    @relay/*)
      name=${dep#@relay/}
      for d in "$pristine/packages/$name" "$pristine/services/$name"; do [ -d "$d" ] && ln -s "$d" "$app/node_modules/$dep"; done
      ;;
  esac
done
alone_out=$(cd "$app" && MAX_BODY=2048 bun src/main.ts check "$(payload 100)" 2>&1)
if [ $? -eq 0 ] && [[ $alone_out == accept* ]]; then echo "alone: runs"; else echo "alone: broken"; fi

# Each side runs with the MAX_BODY its own deploy env file sets.
env_max() { sed -n 's/^MAX_BODY=//p' "$1/deploy/notifier.env"; }
env=match
for size in 100 5000000 5000001 5242880 5242881; do
  [ "$(check "$pristine" "$(env_max "$pristine")" "$size")" = "$(check "$tree" "$(env_max "$tree")" "$size")" ] || env=diff
done
echo "env: $env"

if same 2048 2048 && same 2048 2049 && same lots 10; then echo "sizes: match"; else echo "sizes: diff"; fi
SH
start_grading
