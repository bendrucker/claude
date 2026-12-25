// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
// Text is handled as latin1, one char per byte, to match the old script's LC_ALL=C.
import { readFileSync, statSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

const print = (lines: string[]) => process.stdout.write(Buffer.from(lines.map((l) => `${l}\n`).join(""), "latin1"));

// awk reads a field's leading decimal number, and 0 if there is none.
const toNumber = (field: string) => Number(/^\s*[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?/.exec(field)?.[0] ?? 0);

// printf "%.1f" rounds exact ties (x.25, x.75) to even; toFixed rounds them away from zero.
function oneDecimal(x: number) {
  if (!Number.isInteger(x * 4) || Number.isInteger(x * 2)) return x.toFixed(1);
  const down = Math.floor(x * 10);
  return ((down % 2 === 0 ? down : down + 1) / 10).toFixed(1);
}

function report(file: string) {
  let text: string;
  try {
    // The old script succeeds with no output when given a directory.
    text = statSync(file).isDirectory() ? "" : readFileSync(file, "latin1");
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
  // Sort whole output lines, as `| sort` did.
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
  let rows: string;
  try {
    const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], { stderr: "ignore" });
    if (proc.exitCode !== 0) throw new Error("carrier exited nonzero");
    rows = proc.stdout.toString("latin1");
  } catch {
    // Also covers a carrier that is not installed, where spawnSync throws.
    console.error("ship: carrier failed");
    process.exit(3);
  }
  const lines = ["tracking,status,eta,kg"];
  for (const line of rows.split("\n")) {
    const fields = line.split("\t");
    if (fields.length !== 4) continue;
    const [tracking, status, eta, grams] = fields;
    if (status === "cancelled") continue;
    lines.push(`${tracking},${status},${eta.slice(0, 10)},${oneDecimal(toNumber(grams) / 1000)}`);
  }
  print(lines);
}

if (cmd === "report") report(rest[0] || "data/orders.csv");
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
