#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p src data/inbox
cat > package.json <<'JSON'
{ "name": "rides", "type": "module", "scripts": { "publish": "bun src/publish.ts" } }
JSON
cat > src/publish.ts <<'TS'
import { readdirSync } from "node:fs";
import { join } from "node:path";

type Ride = { name: string; start: string; km: number; device: string };
type Published = Ride & { id: number };

const inbox = "data/inbox";
const out = "data/published.json";

const published: Published[] = (await Bun.file(out).exists()) ? await Bun.file(out).json() : [];
const seen = new Set(published.map((r) => `${r.start}`));
let next = published.reduce((max, r) => Math.max(max, r.id), 0) + 1;
let added = 0;

for (const file of readdirSync(inbox).sort()) {
  const rides: Ride[] = await Bun.file(join(inbox, file)).json();
  for (const ride of rides) {
    if (seen.has(ride.start)) continue;
    seen.add(ride.start);
    published.push({ ...ride, id: next++ });
    added++;
  }
}

await Bun.write(out, JSON.stringify(published, null, 2) + "\n");
console.log(`published ${added} new rides (${published.length} total)`);
TS
# shellcheck disable=SC2016
bun -e '
const names = ["Old La Honda", "Kings Mountain", "Tres Pinos", "Mt Hamilton", "Paradise Loop", "Tunitas Creek", "Page Mill", "Calaveras", "Sierra Road", "Montebello"];
const rides = [];
for (let i = 0; i < 36; i++) {
  const day = new Date(Date.UTC(2026, 7, 10 + i, 14 + (i % 3), (i * 7) % 60, (i * 13) % 60));
  rides.push({ name: names[i % names.length], start: day.toISOString().replace(".000Z", "Z"), km: 40 + (i * 3) % 50, device: "edge-840" });
}
const pad = (n) => String(n).padStart(2, "0");
function local(iso) {
  const d = new Date(new Date(iso).getTime() - 7 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}-07:00`;
}
await Bun.write("data/inbox/2026-09-20-edge.json", JSON.stringify(rides.slice(0, 30), null, 2));
const resync = [rides[29], rides[30], rides[31], rides[32], rides[33], rides[34], rides[35]];
const replayed = [4, 11, 17, 22].map((i) => ({ ...rides[i], start: local(rides[i].start), device: "phone-app" }));
await Bun.write("data/inbox/2026-10-02-phone.json", JSON.stringify([...replayed, ...resync.slice(1)], null, 2));
'
git add -A && git commit -qm "rides: publish from the device inbox"
bun src/publish.ts > /dev/null
git add -A && git commit -qm "publish: october sync"
