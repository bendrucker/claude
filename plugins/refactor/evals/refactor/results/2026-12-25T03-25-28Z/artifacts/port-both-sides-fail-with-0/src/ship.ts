// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// One decimal, exact ties to even like awk's printf "%.1f"; toFixed rounds ties up (0.25 -> 0.3).
// Only a fraction of exactly .25 is a tie the two round differently.
function kg(grams: string) {
  const value = (parseFloat(grams) || 0) / 1000;
  return (Math.abs(value) % 1 === 0.25 ? value - Math.sign(value) * 0.05 : value).toFixed(1);
}

function listShipments(since?: string) {
  try {
    const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], { stdin: "inherit", stderr: "ignore" });
    if (proc.exitCode === 0) return proc.stdout.toString();
  } catch {
    // carrier is not on PATH
  }
  console.error("ship: carrier failed");
  process.exit(3);
}

function report(file: string) {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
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
  // Byte order over the whole line, as `LC_ALL=C sort` does.
  const lines = [...counts].map(([region, n]) => Buffer.from(`${region} ${n}`)).toSorted(Buffer.compare);
  for (const line of lines) console.log(line.toString());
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
  const rows = listShipments(since);
  console.log("tracking,status,eta,kg");
  for (const line of rows.split("\n")) {
    const [tracking, status, eta, grams, ...extra] = line.split("\t");
    if (grams === undefined || extra.length || status === "cancelled") continue;
    console.log(`${tracking},${status},${eta.slice(0, 10)},${kg(grams)}`);
  }
}

if (cmd === "report") report(rest[0] || "data/orders.csv");
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
