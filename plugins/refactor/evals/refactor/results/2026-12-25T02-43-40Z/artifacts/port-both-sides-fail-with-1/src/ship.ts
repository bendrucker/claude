// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync, statSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Data is handled as latin1, one code unit per byte, so any encoding passes through
// unchanged and sorting is by byte, as under LC_ALL=C.
const print = (line: string) => process.stdout.write(Buffer.from(`${line}\n`, "latin1"));

// printf "%.1f": an exact binary tie (x.25, x.75) rounds to even, where toFixed rounds up.
function oneDecimal(x: number) {
  if (!Number.isInteger(x * 4) || Number.isInteger(x * 2)) return x.toFixed(1);
  const down = Math.floor(x * 10);
  return ((down % 2 === 0 ? down : down + 1) / 10).toFixed(1);
}

function report(file = "data/orders.csv") {
  let text: string;
  try {
    if (statSync(file).isDirectory()) {
      console.error(`ship: ${file} is a directory: skipped`);
      return;
    }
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
  let rows: string | undefined;
  try {
    const argv = ["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])];
    const proc = Bun.spawnSync(argv, { stdin: "inherit", stderr: "ignore" });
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
    // Like awk, take the leading number and count anything else as 0.
    const kg = (parseFloat(grams) || 0) / 1000;
    print(`${tracking},${status},${eta.slice(0, 10)},${oneDecimal(kg)}`);
  }
}

if (cmd === "report") report(rest[0] || undefined);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
