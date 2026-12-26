// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Text is handled as latin1, one character per byte, so sorting and slicing are bytewise and
// input that is not valid UTF-8 passes through unchanged.
const printLines = (lines: string[]) =>
  process.stdout.write(Buffer.from(lines.map((line) => `${line}\n`).join(""), "latin1"));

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
  printLines([...counts].map(([region, count]) => `${region} ${count}`).toSorted());
}

// One decimal, exact ties to even (250 g is 0.2), where toFixed alone rounds ties up.
// x.25 is the only such tie that toFixed gets wrong. Non-numeric weights count as 0.
function kg(grams: string) {
  const value = (parseFloat(grams) || 0) / 1000;
  return (Math.abs(value) % 1 === 0.25 ? value - Math.sign(value) * 0.05 : value).toFixed(1);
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
    // carrier is not installed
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
  for (const line of listShipments(since).split("\n")) {
    const fields = line.split("\t");
    if (fields.length !== 4) continue;
    const [tracking, status, eta, grams] = fields;
    if (status === "cancelled") continue;
    lines.push(`${tracking},${status},${eta.slice(0, 10)},${kg(grams)}`);
  }
  printLines(lines);
}

if (cmd === "report") report(rest[0] || "data/orders.csv");
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
