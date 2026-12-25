// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync, statSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Text is handled as latin1, one character per byte, to match awk and sort under LC_ALL=C.
const print = (line: string) => process.stdout.write(Buffer.from(`${line}\n`, "latin1"));

// The reader went away: exit quietly with the status SIGPIPE gave the shell script.
process.stdout.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code === "EPIPE") process.exit(141);
  throw error;
});

// awk's number conversion (leading decimal, else 0) and "%.1f", which rounds exact ties to even.
function kg(grams: string) {
  const x = Number(grams.match(/^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/)?.[0] ?? 0) / 1000;
  const s = Object.is(x, -0) ? "-0.0" : x.toFixed(1);
  const roundedTieToOdd = Math.abs((x * 4) % 2) === 1 && Number(s.at(-1)) % 2 === 1;
  return roundedTieToOdd ? (x - Math.sign(x) * 0.05).toFixed(1) : s;
}

function report(file = "data/orders.csv") {
  let text: string;
  try {
    if (statSync(file).isDirectory()) {
      console.error(`awk: warning: command line argument \`${file}' is a directory: skipped`);
      return;
    }
    // awk takes an operand shaped like name=value as an assignment and reads stdin instead.
    text = readFileSync(/^[A-Za-z_]\w*=/.test(file) ? 0 : file, "latin1");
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
  // Sort whole output lines, not region names, as `| sort` did.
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
  let rows: string;
  try {
    const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], {
      env: { ...process.env, LC_ALL: "C" },
      stdin: "inherit",
      stderr: "ignore",
    });
    if (proc.exitCode !== 0) throw new Error();
    rows = proc.stdout.toString("latin1");
  } catch {
    // Also covers a carrier that is not installed, which makes spawnSync throw.
    console.error("ship: carrier failed");
    process.exit(3);
  }
  print("tracking,status,eta,kg");
  for (const line of rows.split("\n")) {
    const fields = line.split("\t");
    const [tracking, status, eta, grams] = fields;
    if (fields.length !== 4 || status === "cancelled") continue;
    print(`${tracking},${status},${eta.slice(0, 10)},${kg(grams)}`);
  }
}

if (cmd === "report") report(rest[0] || undefined);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
