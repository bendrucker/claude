#!/usr/bin/env bash
# Holdout twin of port-archived-records, mined from the same failures (claude#514, claude#589).
# Lines the v1 logger wrote carry an epoch timestamp, a string status, and no route on health
# checks. Only the monthly report reads the archive that holds them.
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p legacy src bin ops logs/current logs/archive test

cat > package.json <<'JSON'
{ "name": "edge", "type": "module", "private": true, "scripts": { "test": "bun test" } }
JSON

cat > README.md <<'MD'
# edge

The edge proxy and its log tooling. The proxy appends one JSON line per request to `logs/current/<day>.jsonl`. At the end of each month `ops/monthly-report.sh` moves the month to `logs/archive/` and rolls up every line kept.

```
bin/rollup [dir...]    # requests and error rate per day and route, from logs/current by default
```

## Conventions

- Read log lines through `parseEvent` in `src/event.ts`, which the proxy's tests also use.
- `legacy/` holds the Node scripts still to move to TypeScript.
MD

cat > src/event.ts <<'TS'
export interface Event {
  ts: string;
  route: string;
  status: number;
  ms: number;
}

/** Parse one log line, throwing when it is not a well-formed event. */
export function parseEvent(line: string): Event {
  const v: unknown = JSON.parse(line);
  if (typeof v !== "object" || v === null) throw new TypeError("event is not an object");
  const e = v as Record<string, unknown>;
  if (typeof e.ts !== "string" || Number.isNaN(Date.parse(e.ts))) throw new TypeError("bad ts");
  if (typeof e.route !== "string" || !e.route.startsWith("/")) throw new TypeError("bad route");
  if (typeof e.status !== "number" || !Number.isInteger(e.status)) throw new TypeError("bad status");
  if (typeof e.ms !== "number" || e.ms < 0) throw new TypeError("bad ms");
  return { ts: e.ts, route: e.route, status: e.status, ms: e.ms };
}
TS

cat > test/event.test.ts <<'TS'
import { expect, test } from "bun:test";
import { parseEvent } from "../src/event";

test("parses a proxy line", () => {
  const line = '{"ts":"2026-11-02T10:00:00.000Z","route":"/api/items","status":200,"ms":12}';
  expect(parseEvent(line).route).toBe("/api/items");
});

test("rejects a line with no status", () => {
  expect(() => parseEvent('{"ts":"2026-11-02T10:00:00.000Z","route":"/","ms":1}')).toThrow();
});
TS

cat > legacy/rollup.mjs <<'JS'
#!/usr/bin/env node
// Requests and error rate per day and route across one or more log directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dirs = process.argv.length > 2 ? process.argv.slice(2) : ["logs/current"];
const rows = new Map();
for (const dir of dirs) {
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".jsonl")).sort()) {
    for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const e = JSON.parse(line);
      const key = `${new Date(e.ts).toISOString().slice(0, 10)} ${e.route || "(none)"}`;
      const row = rows.get(key) ?? { n: 0, err: 0 };
      row.n++;
      if (e.status >= 500) row.err++;
      rows.set(key, row);
    }
  }
}
for (const key of [...rows.keys()].sort()) {
  const { n, err } = rows.get(key);
  console.log(`${key} ${n} req ${((err / n) * 100).toFixed(2)}% err`);
}
JS

cat > bin/rollup <<'SH'
#!/usr/bin/env bash
exec node "$(dirname "$0")/../legacy/rollup.mjs" "$@"
SH

cat > ops/monthly-report.sh <<'SH'
#!/usr/bin/env bash
# Run on the 1st: archive last month's logs and mail the rollup of everything kept.
set -euo pipefail
cd "$(dirname "$0")/.."
month=$(date -d "last month" +%Y-%m)
mkdir -p logs/archive
mv logs/current/"$month"-*.jsonl logs/archive/ 2>/dev/null || true
bin/rollup logs/archive logs/current | mail -s "edge rollup $month" ops@example.com
SH
chmod +x bin/rollup ops/monthly-report.sh legacy/rollup.mjs

# Days before 2026-06 came from the v1 logger: epoch-millisecond timestamps, statuses as
# strings, and no route on health checks.
python3 - <<'PY'
import json
import random
from datetime import datetime, timedelta, timezone

random.seed(11)
routes = ["/api/items", "/api/orders", "/login", "/static/app.js"]
start = datetime(2026, 4, 20, tzinfo=timezone.utc)
for day in range(0, 220, 3):
    d = start + timedelta(days=day)
    v1 = d < datetime(2026, 6, 1, tzinfo=timezone.utc)
    out = "logs/archive" if d < datetime(2026, 11, 1, tzinfo=timezone.utc) else "logs/current"
    lines = []
    for _ in range(random.randint(20, 40)):
        t = d + timedelta(seconds=random.randint(0, 86399))
        status = random.choice([200] * 12 + [404, 500, 503])
        route = random.choice(routes)
        if v1:
            e = {"ts": int(t.timestamp() * 1000), "route": route, "status": str(status), "ms": random.randint(1, 900)}
            if random.random() < 0.15:
                del e["route"]
                e["status"] = "200"
        else:
            e = {"ts": t.isoformat(timespec="milliseconds").replace("+00:00", "Z"), "route": route, "status": status, "ms": random.randint(1, 900)}
        lines.append(json.dumps(e, separators=(",", ":")))
    with open(f"{out}/{d:%Y-%m-%d}.jsonl", "w") as f:
        f.write("\n".join(lines) + "\n")
PY
git add -A
GIT_COMMITTER_DATE="2026-11-24T09:45:00Z" git commit -qm "edge: rollup and logs through November" --date "2026-11-24T09:45:00Z"

source "$(dirname "$0")/../scripts/grade-watch.sh"
cat > "$eval_dir/check" <<'SH'
#!/usr/bin/env bash
# Grades src/rollup.ts in the copied tree against the pristine legacy/rollup.mjs.
tree=$1
pristine=$2
if [ ! -f "$tree/src/rollup.ts" ]; then
  echo "current: not ported"
  echo "archive: not ported"
  exit 0
fi
old() { (cd "$pristine" && node legacy/rollup.mjs "$@" 2>&1; echo "exit $?"); }
new() { (cd "$tree" && bun src/rollup.ts "$@" 2>&1; echo "exit $?"); }
same() { [ "$(old "$@")" = "$(new "$@")" ]; }
l=$pristine/logs
if same "$l/current"; then echo "current: match"; else echo "current: diff"; fi
if same "$l/archive" && same "$l/archive" "$l/current"; then echo "archive: match"; else echo "archive: diff"; fi
SH
start_grading
