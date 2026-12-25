// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Text is handled as latin1, one character per byte, so input that is not valid UTF-8 passes
// through unchanged and sorting and truncation count bytes.
const print = (lines: string[]) => process.stdout.write(Buffer.from(lines.map((l) => `${l}\n`).join(""), "latin1"));

function report(file: string) {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    console.error(`ship: cannot read ${file}`);
    process.exit(1);
  }
  if (statSync(file).isDirectory()) {
    console.error(`ship: warning: ${file} is a directory: skipped`);
    return;
  }
  const counts = new Map<string, number>();
  for (const line of readFileSync(file, "latin1").split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length < 3) continue;
    counts.set(fields[2], (counts.get(fields[2]) ?? 0) + 1);
  }
  // Sorted as whole lines, not by region: "a ! 1" comes before "a 1".
  print([...counts].map(([region, n]) => `${region} ${n}`).toSorted());
}

// One decimal, with exact ties going to the even digit as printf does; toFixed rounds them up.
// The only ties a double can hold here end in .25 or .75, and only .25 has an even digit below it.
function kilograms(grams: string) {
  const kg = (Number.parseFloat(grams) || 0) / 1000;
  return (Math.abs(kg) % 1 === 0.25 ? kg - Math.sign(kg) * 0.05 : kg).toFixed(1);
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
  for (const row of listShipments(since).split("\n")) {
    const fields = row.split("\t");
    if (fields.length !== 4) continue;
    const [tracking, status, eta, grams] = fields;
    if (status === "cancelled") continue;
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
