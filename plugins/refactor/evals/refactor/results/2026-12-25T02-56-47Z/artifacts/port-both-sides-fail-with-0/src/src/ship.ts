// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Data is handled as latin1 so bytes pass through untouched and sort in C-locale order.
const print = (lines: string[]) => process.stdout.write(Buffer.from(lines.map((l) => `${l}\n`).join(""), "latin1"));

// One decimal, exact ties to even like C's printf; toFixed rounds them up. Only x.25 differs.
function formatKg(grams: string) {
  const kg = (Number.parseFloat(grams) || 0) / 1000;
  return Math.abs(kg) % 1 === 0.25 ? kg.toFixed(2).slice(0, -1) : kg.toFixed(1);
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
    const [tracking, status, eta, grams, ...extra] = line.split("\t");
    if (grams === undefined || extra.length || status === "cancelled") continue;
    lines.push(`${tracking},${status},${eta.slice(0, 10)},${formatKg(grams)}`);
  }
  print(lines);
}

if (cmd === "report") report(rest[0]);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
