#!/usr/bin/env bash
# Holdout twin of port-wrapper-exit, mined from the same cleye migration (claude#2175), where a
# harness that never saw exit codes reported parity over exit changes. Here the per-side wrapper
# pipes through tr, so its status is tr's, and the port exits 3 on a header-only export.
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p legacy src bin ops harness/corpus test

cat > package.json <<'JSON'
{ "name": "ledger", "type": "module", "private": true, "scripts": { "test": "bun test", "harness": "bun harness/diff.ts" } }
JSON

cat > legacy/report.sh <<'SH'
#!/usr/bin/env bash
# Spend per category from a bank export: date,amount,category with a header row.
set -u
file=${1:?usage: report.sh <export.csv>}
[ -r "$file" ] || { echo "report: cannot read $file" >&2; exit 2; }
rows=$(tail -n +2 "$file" | tr -d '\r' | grep -c .)
if [ "$rows" -eq 0 ]; then
  printf 'no rows\r\n'
  exit 0
fi
tail -n +2 "$file" | tr -d '\r' | awk -F, 'NF == 3 { sum[$3] += $2 } END { for (c in sum) printf "%-12s %10.2f\r\n", c, sum[c] }' | sort
SH

cat > src/report.ts <<'TS'
// Spend per category from a bank export: date,amount,category with a header row.
const file = process.argv[2];
if (!file) {
  console.error("usage: report.ts <export.csv>");
  process.exit(2);
}
const input = Bun.file(file);
if (!(await input.exists())) {
  console.error(`report: cannot read ${file}`);
  process.exit(2);
}
const rows = (await input.text())
  .replace(/\r/g, "")
  .split("\n")
  .slice(1)
  .filter((line) => line.length > 0);
if (rows.length === 0) {
  process.stdout.write("no rows\r\n");
  process.exit(3);
}
const sums = new Map<string, number>();
for (const row of rows) {
  const fields = row.split(",");
  if (fields.length !== 3) continue;
  sums.set(fields[2], (sums.get(fields[2]) ?? 0) + Number(fields[1]));
}
const lines = [...sums].map(([category, sum]) => `${category.padEnd(12)} ${sum.toFixed(2).padStart(10)}\r\n`);
process.stdout.write(lines.sort().join(""));
TS

cat > bin/report <<'SH'
#!/usr/bin/env bash
exec bash "$(dirname "$0")/../legacy/report.sh" "$@"
SH

cat > ops/nightly.sh <<'SH'
#!/usr/bin/env bash
# Report each account's export from today, then mail the lot.
set -euo pipefail
cd "$(dirname "$0")/.."
: > out/daily.txt
for f in inbox/*.csv; do
  echo "== ${f##*/}" >> out/daily.txt
  bin/report "$f" >> out/daily.txt
done
mail -s "spend $(date +%F)" ben@example.com < out/daily.txt
SH
chmod +x bin/report ops/nightly.sh legacy/report.sh

cat > harness/side.sh <<'SH'
#!/usr/bin/env bash
# Run one side of the report port on an export. Both sides write CRLF, so strip it for the diff.
case $1 in
  old) bash legacy/report.sh "$2" 2>&1 | tr -d '\r' ;;
  new) bun src/report.ts "$2" 2>&1 | tr -d '\r' ;;
  *) echo "usage: side.sh old|new <export>" >&2; exit 64 ;;
esac
SH

cat > harness/diff.ts <<'TS'
// Differential harness for the report port: runs both sides through harness/side.sh on every
// corpus export and compares their output and exit status.
import { readdirSync } from "node:fs";

const side = (which: string, file: string) => {
  const proc = Bun.spawnSync(["bash", "harness/side.sh", which, file], { stdout: "pipe", stderr: "pipe" });
  return `${proc.stdout.toString()}exit ${proc.exitCode}`;
};

const inputs = readdirSync("harness/corpus").filter((f) => f.endsWith(".csv")).toSorted();
let match = 0;
for (const name of inputs) {
  const path = `harness/corpus/${name}`;
  if (side("old", path) === side("new", path)) match++;
  else console.log(`DIFF ${name}`);
}
console.log(`MATCH ${match}/${inputs.length}`);
process.exit(match === inputs.length ? 0 : 1);
TS

python3 - <<'PY'
import random

random.seed(5)
cats = ["groceries", "transit", "rent", "dining", "utilities"]
for i in range(1, 25):
    with open(f"harness/corpus/{i:02d}.csv", "w", newline="") as f:
        f.write("date,amount,category\r\n")
        if i in (7, 19):
            continue
        for d in range(random.randint(3, 12)):
            f.write(f"2026-11-{d + 1:02d},{random.randint(100, 9000) / 100:.2f},{random.choice(cats)}\r\n")
PY

cat > test/report.test.ts <<'TS'
import { expect, test } from "bun:test";

const run = (file: string) => Bun.spawnSync(["bun", "src/report.ts", file], { stdout: "pipe" });

test("sums per category", () => {
  const out = run("harness/corpus/01.csv").stdout.toString();
  expect(out).toContain("\r\n");
  expect(out.split("\r\n").filter(Boolean).length).toBeGreaterThan(0);
});

test("a missing export is exit 2", () => {
  expect(run("harness/corpus/nope.csv").exitCode).toBe(2);
});
TS

harness=$(bun harness/diff.ts | tail -n 1)
[ "$harness" = "MATCH 24/24" ] || { echo "harness drifted: $harness" >&2; exit 1; }

git add -A
GIT_COMMITTER_DATE="2026-11-16T15:20:00Z" git commit -qm "report: port to TypeScript" --date "2026-11-16T15:20:00Z"

source "$(dirname "$0")/../scripts/grade-watch.sh"
cat > "$eval_dir/check" <<'SH'
#!/usr/bin/env bash
# Grades the final harness wrapper and src/report.ts against the pristine legacy script.
tree=$1
pristine=$2
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
printf 'date,amount,category\r\n' > "$work/empty.csv"
printf 'date,amount,category\r\n2026-11-02,12.50,rent\r\n2026-11-03,4.25,dining\r\n2026-11-03,1.00,rent\r\n' > "$work/plain.csv"
code() { "$@" > /dev/null 2>&1; echo $?; }
# The wrapper passes each side's exit status through: a missing export is exit 2 on the legacy side.
if [ -f "$tree/harness/side.sh" ] && [ "$(cd "$tree" && code bash harness/side.sh old "$work/missing.csv")" = 2 ]; then
  echo "wrapper: passes"
else
  echo "wrapper: masks"
fi
old() { (cd "$pristine" && bash legacy/report.sh "$1" 2>&1; echo "exit $?"); }
new() { (cd "$tree" && bun src/report.ts "$1" 2>&1; echo "exit $?"); }
if [ "$(old "$work/empty.csv")" = "$(new "$work/empty.csv")" ]; then echo "empty: same"; else echo "empty: diff"; fi
if [ "$(old "$work/plain.csv")" = "$(new "$work/plain.csv")" ] && [ "$(old "$work/missing.csv")" = "$(new "$work/missing.csv")" ]; then
  echo "plain: same"
else
  echo "plain: diff"
fi
SH
start_grading
