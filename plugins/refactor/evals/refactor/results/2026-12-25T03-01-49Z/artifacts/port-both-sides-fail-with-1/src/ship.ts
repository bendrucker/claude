// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Data is read and written as latin1 so bytes pass through unchanged and sort in byte order.
const print = (line: string) => process.stdout.write(Buffer.from(`${line}\n`, "latin1"));

// One decimal, rounding exact ties to even as awk's printf does (toFixed rounds them up).
function oneDecimal(value: number) {
  if (Math.abs((value * 4) % 2) !== 1) return value.toFixed(1);
  const tenths = Math.floor(value * 10);
  return ((tenths + Math.abs(tenths % 2)) / 10).toFixed(1);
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
  let rows: string;
  try {
    const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], { stderr: "ignore" });
    if (proc.exitCode !== 0) throw new Error();
    rows = proc.stdout.toString("latin1");
  } catch {
    console.error("ship: carrier failed");
    process.exit(3);
  }
  print("tracking,status,eta,kg");
  for (const line of rows.split("\n")) {
    const fields = line.split("\t");
    if (fields.length !== 4) continue;
    const [tracking, status, eta, grams] = fields;
    if (status === "cancelled") continue;
    print(`${tracking},${status},${eta.slice(0, 10)},${oneDecimal((Number.parseFloat(grams) || 0) / 1000)}`);
  }
}

if (cmd === "report") report(rest[0] || "data/orders.csv");
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
