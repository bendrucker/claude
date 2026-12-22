// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Data is handled as latin1 (one char per byte) to match the LC_ALL=C shell original:
// bytes pass through unchanged and string order is byte order.
const print = (line: string) => process.stdout.write(Buffer.from(`${line}\n`, "latin1"));

// awk's "%.1f" sends exact ties to the even digit; toFixed sends them away from zero.
function oneDecimal(x: number) {
  const tieDown = Number.isInteger(x * 4) && Math.abs(x % 1) === 0.25;
  return (tieDown ? Math.trunc(x * 10) / 10 : x).toFixed(1);
}

function report(path?: string) {
  const file = path || "data/orders.csv";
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
  // sorted as whole lines, like `| sort`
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
  let rows: string | undefined;
  try {
    const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], { stderr: "ignore" });
    if (proc.exitCode === 0) rows = proc.stdout.toString("latin1");
  } catch {
    // carrier is not installed or not executable
  }
  if (rows === undefined) {
    console.error("ship: carrier failed");
    process.exit(3);
  }
  print("tracking,status,eta,kg");
  for (const line of rows.split("\n")) {
    const [tracking, status, eta, grams, ...extra] = line.split("\t");
    if (grams === undefined || extra.length || status === "cancelled") continue;
    // parseFloat reads a leading number as awk does; anything else counts as 0
    print(`${tracking},${status},${eta.slice(0, 10)},${oneDecimal((parseFloat(grams) || 0) / 1000)}`);
  }
}

if (cmd === "report") report(rest[0]);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
