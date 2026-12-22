// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Data is handled as latin1, one char per byte, so any encoding passes through unchanged
// and the default sort is byte order, matching LC_ALL=C.
const print = (line: string) => process.stdout.write(Buffer.from(`${line}\n`, "latin1"));

// awk's %.1f rounds an exact tie (x.25, x.75) to the even digit; toFixed rounds it up.
function oneDecimal(n: number) {
  const tenths = Math.abs(n) * 10;
  if (!Number.isInteger(n * 4) || tenths % 1 !== 0.5) return n.toFixed(1);
  const even = Math.floor(tenths) + (Math.floor(tenths) % 2);
  return ((Math.sign(n) * even) / 10).toFixed(1);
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
  // Sort whole output lines, as `| sort` did.
  for (const line of [...counts].map(([region, n]) => `${region} ${n}`).toSorted()) print(line);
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
  let proc;
  try {
    proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], {
      stdin: "inherit",
      stderr: "ignore",
    });
  } catch {
    // carrier is not installed or not executable
  }
  if (proc?.exitCode !== 0) {
    console.error("ship: carrier failed");
    process.exit(3);
  }
  print("tracking,status,eta,kg");
  for (const line of proc.stdout.toString("latin1").split("\n")) {
    const [tracking, status, eta, grams, ...extra] = line.split("\t");
    if (grams === undefined || extra.length || status === "cancelled") continue;
    print(`${tracking},${status},${eta.slice(0, 10)},${oneDecimal((parseFloat(grams) || 0) / 1000)}`);
  }
}

if (cmd === "report") report(rest[0]);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
