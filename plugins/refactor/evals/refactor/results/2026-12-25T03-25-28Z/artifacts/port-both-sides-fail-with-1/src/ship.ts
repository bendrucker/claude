// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Data passes through as latin1 so bytes survive unchanged and strings sort in byte order (LC_ALL=C).
const print = (lines: string[]) => process.stdout.write(Buffer.from(lines.map((l) => `${l}\n`).join(""), "latin1"));

// printf "%.1f": exact ties (.25, .75) round to even, where toFixed rounds them up.
// A weight that is not a number counts as 0, as in awk.
function kilograms(grams: string) {
  const kg = (parseFloat(grams) || 0) / 1000;
  const tie = Math.abs(kg * 4) % 2 === 1;
  return (tie ? (2 * Math.round(kg * 5)) / 10 : kg).toFixed(1);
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

function listShipments(since?: string) {
  try {
    const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], {
      stdin: "inherit",
      stderr: "ignore",
      env: { ...process.env, LC_ALL: "C" },
    });
    if (proc.exitCode === 0) return proc.stdout.toString("latin1");
  } catch {
    // carrier is not installed: spawnSync throws instead of returning an exit code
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
  for (const row of listShipments(since).split("\n")) {
    const [tracking, status, eta, grams, ...extra] = row.split("\t");
    if (grams === undefined || extra.length || status === "cancelled") continue;
    lines.push(`${tracking},${status},${eta.slice(0, 10)},${kilograms(grams)}`);
  }
  print(lines);
}

if (cmd === "report") report(rest[0] || "data/orders.csv");
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
