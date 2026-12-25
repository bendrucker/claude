// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// A reader that closes the pipe early (`| head`) ends the run quietly with SIGPIPE's status.
process.stdout.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EPIPE") throw error;
  process.exit(141);
});

// Text is handled as latin1, one char per byte, to match the old script's LC_ALL=C.
const print = (line: string) => process.stdout.write(Buffer.from(`${line}\n`, "latin1"));

function report(path: string | undefined) {
  const file = path || "data/orders.csv";
  let text: string;
  try {
    // The old script's awk skipped a directory with a warning and exited 0.
    if (statSync(file).isDirectory()) {
      console.error(`awk: warning: command line argument \`${file}' is a directory: skipped`);
      return;
    }
    accessSync(file, constants.R_OK);
    // awk read stdin for "-" and for names shaped like a `var=value` assignment.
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
  // Sort whole output lines, as `| sort` did.
  for (const line of [...counts].map(([region, n]) => `${region} ${n}`).toSorted()) print(line);
}

// awk's "%.1f" rounds an exact tie (.25, .75) to even; toFixed rounds it away from zero.
function oneDecimal(x: number) {
  if (!Number.isInteger(x * 4) || Number.isInteger(x * 2)) return x.toFixed(1);
  const below = Math.floor(x * 10);
  return ((below % 2 === 0 ? below : below + 1) / 10).toFixed(1);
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
  const list = ["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])];
  let rows: string | undefined;
  try {
    const proc = Bun.spawnSync(list, { env: { ...process.env, LC_ALL: "C" }, stdin: "inherit", stderr: "ignore" });
    if (proc.exitCode === 0) rows = proc.stdout.toString("latin1");
  } catch {
    // carrier is missing or not executable
  }
  if (rows === undefined) {
    console.error("ship: carrier failed");
    process.exit(3);
  }
  print("tracking,status,eta,kg");
  for (const line of rows.split("\n")) {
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
