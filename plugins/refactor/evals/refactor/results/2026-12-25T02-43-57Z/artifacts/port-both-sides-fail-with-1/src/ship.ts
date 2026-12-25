// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Text is handled as latin1, one character per byte, so sorting and truncation work on bytes
// and any input encoding passes through unchanged.
function print(lines: string[]) {
  process.stdout.write(Buffer.from(lines.map((line) => `${line}\n`).join(""), "latin1"));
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

// Leading decimal number, 0 when there is none: "12kg" is 12, "n/a" and "" are 0.
function leadingNumber(text: string) {
  return Number(/^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(text)?.[1] ?? 0);
}

// One decimal, exact ties to even like printf: 1.25 is 1.2. toFixed rounds ties away from
// zero, which differs only for x.25; the other exact tie, x.75, goes to x.8 either way.
function oneDecimal(x: number) {
  return (Math.abs(x) % 1 === 0.25 ? x - Math.sign(x) * 0.05 : x).toFixed(1);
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
    lines.push(`${tracking},${status},${eta.slice(0, 10)},${oneDecimal(leadingNumber(grams) / 1000)}`);
  }
  print(lines);
}

if (cmd === "report") report(rest[0] || "data/orders.csv");
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
