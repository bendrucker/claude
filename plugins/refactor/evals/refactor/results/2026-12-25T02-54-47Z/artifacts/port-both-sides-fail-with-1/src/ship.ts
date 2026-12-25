// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Data passes through as bytes (latin1), so any encoding survives and sorting is by byte.
const print = (lines: string[]) => process.stdout.write(Buffer.from(lines.map((l) => `${l}\n`).join(""), "latin1"));

// One decimal, exact ties to even like printf %.1f; toFixed alone rounds 2.25 up to 2.3.
const oneDecimal = (n: number) => (Math.abs(n) % 1 === 0.25 ? Math.trunc(n * 10) / 10 : n).toFixed(1);

function listShipments(since?: string) {
  try {
    const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], {
      env: { ...process.env, LC_ALL: "C" },
      stdin: "inherit",
      stderr: "ignore",
    });
    if (proc.exitCode === 0) return proc.stdout.toString("latin1");
  } catch {
    // carrier is not installed: reported like any other carrier failure
  }
  console.error("ship: carrier failed");
  process.exit(3);
}

function report(arg?: string) {
  const file = arg || "data/orders.csv";
  let text: string;
  try {
    text = readFileSync(file, "latin1");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EISDIR") {
      // Same as the awk version: warn, report nothing, succeed.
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
  const out = ["tracking,status,eta,kg"];
  for (const line of listShipments(since).split("\n")) {
    const [tracking, status, eta, grams, ...extra] = line.split("\t");
    if (grams === undefined || extra.length || status === "cancelled") continue;
    out.push(`${tracking},${status},${eta.slice(0, 10)},${oneDecimal((parseFloat(grams) || 0) / 1000)}`);
  }
  print(out);
}

if (cmd === "report") report(rest[0]);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
