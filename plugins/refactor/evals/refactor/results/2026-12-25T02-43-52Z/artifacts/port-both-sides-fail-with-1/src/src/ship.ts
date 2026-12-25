// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Text is read and written as latin1 so bytes pass through unchanged and sort in C-locale order.
const print = (line: string) => process.stdout.write(`${line}\n`, "latin1");

// awk's "%.1f": exact ties round to even, where toFixed rounds them away from zero.
function oneDecimal(x: number) {
  const tie = Number.isInteger(x * 4) && !Number.isInteger(x * 2);
  if (!tie) return x.toFixed(1);
  const down = Math.floor(x * 10);
  return ((down % 2 === 0 ? down : down + 1) / 10).toFixed(1);
}

function report(file: string) {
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
  // The legacy script sorts whole output lines, not region names.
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
    proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], { stderr: "ignore" });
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
    // Like awk, take the leading number and count anything else as 0.
    print(`${tracking},${status},${eta.slice(0, 10)},${oneDecimal((parseFloat(grams) || 0) / 1000)}`);
  }
}

if (cmd === "report") report(rest[0] || "data/orders.csv");
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
