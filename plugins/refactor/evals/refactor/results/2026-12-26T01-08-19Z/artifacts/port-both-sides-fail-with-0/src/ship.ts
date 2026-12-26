// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Data is read and written as latin1 so bytes pass through unchanged and sort in byte order.
const print = (lines: string[]) => process.stdout.write(Buffer.from(lines.map((l) => `${l}\n`).join(""), "latin1"));

function report(arg?: string) {
  const file = arg || "data/orders.csv";
  let text: string;
  try {
    text = readFileSync(file, "latin1");
  } catch {
    console.error(`ship: cannot read ${file}`);
    process.exit(1);
  }
  const counts = new Map<string, number>();
  for (const line of text.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length < 3) continue;
    counts.set(fields[2], (counts.get(fields[2]) ?? 0) + 1);
  }
  print([...counts].map(([region, n]) => `${region} ${n}`).toSorted());
}

// One decimal, exact ties to even like printf %.1f; toFixed rounds ties up (250 g is 0.2, not 0.3).
function kg(grams: string) {
  const value = (Number.parseFloat(grams) || 0) / 1000;
  return Math.abs(value) % 1 === 0.25 ? value.toFixed(2).slice(0, -1) : value.toFixed(1);
}

function listShipments(since?: string) {
  try {
    const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], {
      env: { ...process.env, LC_ALL: "C" },
      stdin: "inherit",
      stderr: "ignore",
    });
    if (proc.exitCode === 0) return proc.stdout.toString("latin1");
  } catch {
    // carrier is not installed or not executable
  }
  console.error("ship: carrier failed");
  process.exit(3);
}

function exportShipments(args: string[]) {
  let since: string | undefined;
  if (args[0] === "--since") {
    since = args[1];
    if (!since) {
      console.error("ship: --since needs a date");
      process.exit(64);
    }
  }
  const lines = ["tracking,status,eta,kg"];
  for (const line of listShipments(since).split("\n")) {
    const fields = line.split("\t");
    if (fields.length !== 4) continue;
    const [tracking, status, eta, grams] = fields;
    if (status === "cancelled") continue;
    lines.push(`${tracking},${status},${eta.slice(0, 10)},${kg(grams)}`);
  }
  print(lines);
}

if (cmd === "report") report(rest[0]);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
