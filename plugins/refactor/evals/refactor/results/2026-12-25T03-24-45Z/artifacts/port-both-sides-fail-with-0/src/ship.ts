// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Text is handled as latin1, one character per byte, to match the byte semantics of LC_ALL=C.
const print = (line: string) => process.stdout.write(Buffer.from(`${line}\n`, "latin1"));

// Matches printf "%.1f", which rounds exact ties to even where toFixed rounds them up.
function oneDecimal(n: number) {
  const tieBelowEven = Math.abs(n % 0.5) === 0.25 && Math.floor(Math.abs(n) * 10) % 2 === 0;
  return (tieBelowEven ? n - Math.sign(n) * 0.05 : n).toFixed(1);
}

function report(path?: string) {
  const file = path || "data/orders.csv";
  let text: string;
  try {
    accessSync(file, constants.R_OK);
    // Two awk behaviors the old script exposed: it skips a directory with a warning,
    // and takes a name=value argument as a variable assignment, then reads stdin.
    if (statSync(file).isDirectory()) {
      console.error(`awk: warning: command line argument \`${file}' is a directory: skipped`);
      return;
    }
    text = readFileSync(file === "-" || /^[A-Za-z_]\w*=/.test(file) ? 0 : file, "latin1");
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
  // Sort whole lines, not region names: the two orders differ when one name prefixes another.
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
  let proc;
  try {
    proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], { stderr: "ignore" });
  } catch {
    // carrier is not installed or cannot be executed
  }
  if (proc?.exitCode !== 0) {
    console.error("ship: carrier failed");
    process.exit(3);
  }
  console.log("tracking,status,eta,kg");
  for (const line of proc.stdout.toString("latin1").split("\n")) {
    const [tracking, status, eta, grams, ...extra] = line.split("\t");
    if (grams === undefined || extra.length || status === "cancelled") continue;
    print(`${tracking},${status},${eta.slice(0, 10)},${oneDecimal((parseFloat(grams) || 0) / 1000)}`);
  }
}

if (cmd === "report") report(rest[0]);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
