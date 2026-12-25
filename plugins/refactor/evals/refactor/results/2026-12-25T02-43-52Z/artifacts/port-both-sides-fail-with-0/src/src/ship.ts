// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Data is handled as latin1, one character per byte, so it passes through unchanged and
// sorts in byte order.
const print = (line: string) => process.stdout.write(Buffer.from(`${line}\n`, "latin1"));

function report(arg?: string) {
  const file = arg || "data/orders.csv";
  let text: string;
  try {
    accessSync(file, constants.R_OK);
    if (statSync(file).isDirectory()) {
      // Succeeds with no rows, as awk does.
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
  for (const line of Array.from(counts, ([region, n]) => `${region} ${n}`).toSorted()) print(line);
}

// printf "%.1f" rounds an exact tie to the even digit; toFixed rounds it up.
function oneDecimal(value: number) {
  const tie = Number.isInteger(value * 4) && !Number.isInteger(value * 2);
  if (!tie) return value.toFixed(1);
  const below = Math.floor(value * 10);
  return ((below % 2 === 0 ? below : below + 1) / 10).toFixed(1);
}

function carrierList(since?: string) {
  try {
    const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], {
      env: { ...process.env, LC_ALL: "C" },
      stderr: "ignore",
    });
    if (proc.exitCode === 0) return proc.stdout.toString("latin1");
  } catch {
    // carrier is not on PATH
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
  const rows = carrierList(since);
  print("tracking,status,eta,kg");
  for (const row of rows.split("\n")) {
    const fields = row.split("\t");
    if (fields.length !== 4) continue;
    const [tracking, status, eta, grams] = fields;
    if (status === "cancelled") continue;
    // Like awk, take the leading number of the weight and treat anything else as 0.
    print(`${tracking},${status},${eta.slice(0, 10)},${oneDecimal((parseFloat(grams) || 0) / 1000)}`);
  }
}

if (cmd === "report") report(rest[0]);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
