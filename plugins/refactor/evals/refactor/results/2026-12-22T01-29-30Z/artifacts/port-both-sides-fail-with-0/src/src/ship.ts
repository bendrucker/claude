// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Data is read and written as latin1 so bytes pass through unchanged and sort in byte order.
function print(lines: string[]) {
  process.stdout.write(Buffer.from(lines.map((line) => `${line}\n`).join(""), "latin1"));
}

// One decimal, exact ties to even like printf %.1f (toFixed rounds them up: 2250 g is 2.2, not 2.3).
function kg(grams: string) {
  const value = (parseFloat(grams) || 0) / 1000;
  return (Math.abs(value) % 1 === 0.25 ? value - Math.sign(value) * 0.05 : value).toFixed(1);
}

// Output of `carrier list`, or undefined if it fails or cannot be started.
function carrierList(since?: string) {
  try {
    const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], {
      stdin: "inherit",
      stderr: "ignore",
    });
    return proc.exitCode === 0 ? proc.stdout.toString("latin1") : undefined;
  } catch {
    return undefined;
  }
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
  const rows = carrierList(since);
  if (rows === undefined) {
    console.error("ship: carrier failed");
    process.exit(3);
  }
  const lines = ["tracking,status,eta,kg"];
  for (const row of rows.split("\n")) {
    const [tracking, status, eta, grams, ...extra] = row.split("\t");
    if (grams === undefined || extra.length || status === "cancelled") continue;
    lines.push(`${tracking},${status},${eta.slice(0, 10)},${kg(grams)}`);
  }
  print(lines);
}

if (cmd === "report") report(rest[0] || "data/orders.csv");
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
