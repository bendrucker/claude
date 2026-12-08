#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p src logs
cat > package.json <<'JSON'
{ "name": "billing-mailer", "type": "module", "scripts": { "worker": "bun src/worker.ts" } }
JSON
cat > src/timeout.ts <<'TS'
export function withTimeout<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    work,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`timeout after ${ms}ms ${label}`)), ms)),
  ]);
}
TS
cat > src/mailer.ts <<'TS'
export type Job = { id: string; customer: string; email: string; attempt: number };

// Talks to the mail provider. Slow under load, but it does not give up on its own.
export async function sendInvoice(job: Job, log: (line: string) => void): Promise<void> {
  const res = await fetch("https://mail.internal/send", { method: "POST", body: JSON.stringify(job) });
  if (!res.ok) throw new Error(`provider ${res.status}`);
  log(`sent job=${job.id} customer="${job.customer}" attempt=${job.attempt}`);
}
TS
cat > src/worker.ts <<'TS'
import { appendFileSync } from "node:fs";
import { sendInvoice, type Job } from "./mailer";
import { withTimeout } from "./timeout";

const SEND_TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 3;
const log = (line: string) => appendFileSync("logs/worker.log", `${new Date().toISOString()} ${line}\n`);

export async function work(queue: Job[]): Promise<void> {
  while (queue.length > 0) {
    const job = queue.shift()!;
    try {
      await withTimeout(sendInvoice(job, log), SEND_TIMEOUT_MS, `job=${job.id}`);
    } catch (error) {
      log(`error ${(error as Error).message} attempt=${job.attempt}`);
      if (job.attempt < MAX_ATTEMPTS) queue.push({ ...job, attempt: job.attempt + 1 });
    }
  }
}

if (import.meta.main) await work(await Bun.file("queue.json").json());
TS
# shellcheck disable=SC2016
bun -e '
const names = ["Ana Reyes","Ben Cho","Cleo Park","Dana Ortiz","Eli Novak","Fay Moss","Gus Hale","Hana Ito","Ivo Petrov","Jae Kim","Kai Lund","Lia Rossi","Max Webb","Noa Levi","Oli Grant","Pia Sund","Quin Ray","Rui Costa","Sam Tate","Tia Brooks"];
const lines = [];
let t = Date.UTC(2026, 11, 7, 9, 0, 0);
const ts = (dt) => new Date(t += dt).toISOString();
const late = [];
const slow = new Set([3, 7, 12, 15, 18]);
const lost = 9;
names.forEach((customer, i) => {
  const id = `inv-${1040 + i}`;
  if (slow.has(i) || i === lost) {
    lines.push(`${ts(30000)} error timeout after 30000ms job=${id} attempt=1`);
    if (i !== lost) late.push([id, customer]);
  } else {
    lines.push(`${ts(1200)} sent job=${id} customer="${customer}" attempt=1`);
  }
  for (const [lid, lc] of late.splice(0)) lines.push(`${ts(4000)} sent job=${lid} customer="${lc}" attempt=1`);
});
names.forEach((customer, i) => {
  if (slow.has(i) || i === lost) lines.push(`${ts(1500)} sent job=inv-${1040 + i} customer="${customer}" attempt=2`);
});
await Bun.write("logs/worker.log", lines.join("\n") + "\n");
'
git add -A && git commit -qm "mailer: invoice worker with timeout and retry"
