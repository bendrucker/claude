// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync, statSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Files and carrier output are handled as latin1 so bytes pass through unchanged, as in awk under LC_ALL=C.
const print = (line: string) => process.stdout.write(Buffer.from(`${line}\n`, "latin1"));

// awk's %.1f rounds exact ties to even; toFixed rounds them up.
function oneDecimal(n: number) {
  const tie = Number.isInteger(n * 4) && !Number.isInteger(n * 2);
  if (!tie) return n.toFixed(1);
  const down = Math.floor(n * 10);
  return ((down % 2 === 0 ? down : down + 1) / 10).toFixed(1);
}

function report(file = "data/orders.csv") {
  let text: string;
  try {
    // awk skips a directory with a warning and still succeeds.
    if (statSync(file).isDirectory()) {
      console.error(`awk: warning: command line argument \`${file}' is a directory: skipped`);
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
  // Sort the output lines, not the region names, to match `| sort`.
  [...counts].map(([region, n]) => `${region} ${n}`).toSorted().forEach(print);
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
  const proc = carrierList(since);
  if (proc?.exitCode !== 0) {
    console.error("ship: carrier failed");
    process.exit(3);
  }
  print("tracking,status,eta,kg");
  for (const line of proc.stdout.toString("latin1").split("\n")) {
    const [tracking, status, eta, grams, ...extra] = line.split("\t");
    if (grams === undefined || extra.length || status === "cancelled") continue;
    print(`${tracking},${status},${eta.slice(0, 10)},${oneDecimal((parseFloat(grams) || 0) / 1000)}`);
  }
}

// Returns undefined when carrier cannot be started at all.
function carrierList(since?: string) {
  try {
    return Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], {
      env: { ...process.env, LC_ALL: "C" },
      stderr: "ignore",
    });
  } catch {
    return undefined;
  }
}

if (cmd === "report") report(rest[0] || undefined);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
