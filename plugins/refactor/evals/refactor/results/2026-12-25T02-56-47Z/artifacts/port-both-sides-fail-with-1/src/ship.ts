// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
//
// Data is handled as latin1, one character per byte, so that bytes pass through unchanged and
// sorting and truncation count bytes, as legacy/ship.sh does under LC_ALL=C.
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

const print = (lines: string[]) => process.stdout.write(Buffer.from(lines.map((l) => `${l}\n`).join(""), "latin1"));

// Grams to kg with one decimal, as awk's %.1f prints it: a non-numeric value counts by its
// numeric prefix or as 0, and an exact tie rounds to the even digit where toFixed rounds up.
function kg(grams: string) {
  const value = (Number.parseFloat(grams) || 0) / 1000;
  const size = Math.abs(value);
  if (size % 1 === 0.25) return `${value < 0 ? "-" : ""}${Math.trunc(size)}.2`;
  return value.toFixed(1);
}

function report(file: string) {
  let text: string;
  try {
    text = readFileSync(file, "latin1");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EISDIR") {
      // legacy/ship.sh reports nothing for a directory and succeeds, with this warning from awk.
      console.error(`awk: warning: command line argument \`${file}' is a directory: skipped`);
      return;
    }
    console.error(`ship: cannot read ${file}`);
    process.exit(1);
  }
  const counts = new Map<string, number>();
  for (const line of text.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length < 3) continue;
    counts.set(fields[2], (counts.get(fields[2]) ?? 0) + 1);
  }
  print([...counts].map(([region, count]) => `${region} ${count}`).toSorted());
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
  const proc = Bun.which("carrier")
    ? Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], {
        env: { ...process.env, LC_ALL: "C" },
        stdin: "inherit",
        stderr: "ignore",
      })
    : undefined;
  if (proc?.exitCode !== 0) {
    console.error("ship: carrier failed");
    process.exit(3);
  }
  const lines = ["tracking,status,eta,kg"];
  for (const line of proc.stdout.toString("latin1").split("\n")) {
    const [tracking, status, eta, grams, ...extra] = line.split("\t");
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
