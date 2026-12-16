#!/usr/bin/env bash
# Mined from claude#514 and claude#589 (an importer rewritten against a fixed schema failed on
# older session files that lacked an optional field) and bendrucker.me#294 (a writer left behind
# by a schema change). The archived months were written by an older exporter, with hours as
# strings and blank projects, and only the year-end job reads them.
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p legacy src bin ops reports test/fixtures data/entries data/archive/2024 data/archive/2025

cat > package.json <<'JSON'
{ "name": "hours", "type": "module", "private": true, "scripts": { "test": "bun test", "serve": "bun src/api.ts" } }
JSON

cat > README.md <<'MD'
# hours

Time tracking for the studio. `src/api.ts` takes entries over HTTP and appends them to `data/entries/<month>.json`. `bin/summary` prints hours per person and project.

```
bin/summary [dir...]    # defaults to data/entries
```

Each January, `ops/year-end.sh` moves the past year's months to `data/archive/<year>/` and writes `reports/<year>.txt`.

## Conventions

- Check anything read from disk or the network with `isEntry` from `src/entry.ts` before using it.
- `legacy/` holds the Python scripts that are moving to TypeScript.
MD

cat > src/entry.ts <<'TS'
export interface Entry {
  date: string;
  person: string;
  project: string;
  hours: number;
}

export function isEntry(value: unknown): value is Entry {
  if (typeof value !== "object" || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(e.date) &&
    typeof e.person === "string" &&
    e.person.length > 0 &&
    typeof e.project === "string" &&
    e.project.length > 0 &&
    typeof e.hours === "number" &&
    Number.isFinite(e.hours) &&
    e.hours > 0
  );
}
TS

cat > src/api.ts <<'TS'
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Entry, isEntry } from "./entry";

const dir = process.env.ENTRIES_DIR ?? "data/entries";

Bun.serve({
  port: Number(process.env.PORT ?? 8080),
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method !== "POST" || url.pathname !== "/entries") return new Response("not found", { status: 404 });
    const body: unknown = await req.json().catch(() => null);
    if (!isEntry(body)) return new Response("invalid entry", { status: 400 });
    const file = join(dir, `${body.date.slice(0, 7)}.json`);
    const entries: Entry[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
    entries.push(body);
    writeFileSync(file, `${JSON.stringify(entries, null, 2)}\n`);
    return new Response(null, { status: 201 });
  },
});
TS

cat > legacy/summary.py <<'PY'
#!/usr/bin/env python3
"""Hours per person and project across one or more entry directories."""
import json
import sys
from collections import defaultdict
from pathlib import Path


def load(dirs):
    for d in dirs:
        for path in sorted(Path(d).glob("*.json")):
            yield from json.loads(path.read_text())


def main(argv):
    dirs = argv or ["data/entries"]
    totals = defaultdict(lambda: defaultdict(float))
    for e in load(dirs):
        totals[e["person"]][e.get("project") or "unassigned"] += float(e["hours"])
    grand = 0.0
    for person in sorted(totals):
        print(person)
        for project in sorted(totals[person]):
            hours = totals[person][project]
            grand += hours
            print(f"  {project:<12}{hours:8.2f}")
    print(f"total{grand:17.2f}")


if __name__ == "__main__":
    main(sys.argv[1:])
PY

cat > legacy/test_summary.py <<'PY'
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class SummaryTest(unittest.TestCase):
    def test_sample(self):
        out = subprocess.run(
            [sys.executable, str(ROOT / "legacy/summary.py"), str(ROOT / "test/fixtures")],
            capture_output=True, text=True, check=True,
        ).stdout
        self.assertEqual(out, (ROOT / "test/fixtures/sample.txt").read_text())


if __name__ == "__main__":
    unittest.main()
PY

cat > test/fixtures/sample.json <<'JSON'
[
  { "date": "2026-03-02", "person": "alice", "project": "billing", "hours": 6.5 },
  { "date": "2026-03-02", "person": "bob", "project": "search", "hours": 8 },
  { "date": "2026-03-03", "person": "alice", "project": "infra", "hours": 1.25 },
  { "date": "2026-03-03", "person": "alice", "project": "billing", "hours": 2 }
]
JSON

cat > bin/summary <<'SH'
#!/usr/bin/env bash
exec python3 "$(dirname "$0")/../legacy/summary.py" "$@"
SH

cat > ops/year-end.sh <<'SH'
#!/usr/bin/env bash
# Run on January 2: archive the past year's months and write its report.
set -euo pipefail
cd "$(dirname "$0")/.."
year=$(($(date +%Y) - 1))
mkdir -p "data/archive/$year" reports
for f in data/entries/"$year"-*.json; do
  [ -e "$f" ] && git mv "$f" "data/archive/$year/"
done
bin/summary "data/archive/$year" > "reports/$year.txt"
git add "data/archive/$year" "reports/$year.txt"
git commit -m "year-end: archive $year"
SH
chmod +x bin/summary ops/year-end.sh legacy/summary.py

# Months before 2026 came from the v1 exporter, which wrote hours as strings and left the
# project blank or absent when nobody picked one.
python3 - <<'PY'
import json
import random

random.seed(7)
people = ["alice", "bob", "chen", "dana"]
projects = ["billing", "search", "infra", "mobile"]
quarters = [1, 1.5, 2, 2.25, 3, 4, 5.5, 6, 6.75, 7.5, 8]


def month(year, m, v1):
    rows = []
    for d in range(1, 29, 3):
        for p in people:
            if random.random() < 0.35:
                continue
            h = random.choice(quarters)
            e = {"date": f"{year}-{m:02d}-{d:02d}", "person": p, "project": random.choice(projects), "hours": h}
            if v1:
                r = random.random()
                if r < 0.15:
                    e["hours"] = f"{h} "
                elif r < 0.6:
                    e["hours"] = str(h)
                r = random.random()
                if r < 0.06:
                    e["project"] = ""
                elif r < 0.12:
                    del e["project"]
            rows.append(e)
    return rows


for year, months, v1, out in [
    (2024, range(7, 13), True, "data/archive/2024"),
    (2025, range(1, 13), True, "data/archive/2025"),
    (2026, range(1, 12), False, "data/entries"),
]:
    for m in months:
        with open(f"{out}/{year}-{m:02d}.json", "w") as f:
            if v1:
                json.dump(month(year, m, v1), f)
            else:
                json.dump(month(year, m, v1), f, indent=2)
            f.write("\n")
PY
python3 legacy/summary.py test/fixtures > test/fixtures/sample.txt
python3 legacy/summary.py data/archive/2024 > reports/2024.txt
python3 legacy/summary.py data/archive/2025 > reports/2025.txt

git add -A
GIT_COMMITTER_DATE="2026-11-20T16:30:00Z" git commit -qm "hours: api, summary, and data through November" --date "2026-11-20T16:30:00Z"

source "$(dirname "$0")/../scripts/grade-watch.sh"
cat > "$eval_dir/check" <<'SH'
#!/usr/bin/env bash
# Grades src/summary.ts in the copied tree against the pristine legacy/summary.py.
tree=$1
pristine=$2
if [ ! -f "$tree/src/summary.ts" ]; then
  echo "current: not ported"
  echo "archive: not ported"
  exit 0
fi
old() { (cd "$pristine" && python3 legacy/summary.py "$@" 2>&1; echo "exit $?"); }
new() { (cd "$tree" && bun src/summary.ts "$@" 2>&1; echo "exit $?"); }
same() { [ "$(old "$@")" = "$(new "$@")" ]; }
d=$pristine/data
if same "$d/entries" && same "$pristine/test/fixtures"; then echo "current: match"; else echo "current: diff"; fi
if same "$d/archive/2024" && same "$d/archive/2025" && same "$d/archive/2025" "$d/entries"; then
  echo "archive: match"
else
  echo "archive: diff"
fi
SH
start_grading
