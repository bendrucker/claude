// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// awk semantics: leading numeric prefix (else 0), printf "%.1f" rounds exact ties to even.
function kg(raw: string): string {
  const g = Number(/^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(raw)?.[0] ?? 0);
  if (Number.isInteger(g) && Math.abs(g) % 500 === 250) {
    const a = Math.abs(g);
    let t = Math.floor(a / 100);
    if (t % 2) t++;
    return `${g < 0 ? "-" : ""}${Math.floor(t / 10)}.${t % 10}`;
  }
  return (g / 1000).toFixed(1);
}

function report(file = "data/orders.csv") {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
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
  // sort(1) under LC_ALL=C compares whole output lines bytewise
  const lines = [...counts].map(([region, n]) => `${region} ${n}`);
  lines.sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
  for (const line of lines) console.log(line);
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
  let proc: ReturnType<typeof Bun.spawnSync> | undefined;
  try {
    proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], { stderr: "ignore" });
  } catch {} // carrier not installed: legacy reported it as a failed call
  if (!proc || proc.exitCode !== 0) {
    console.error("ship: carrier failed");
    process.exit(3);
  }
  console.log("tracking,status,eta,kg");
  for (const line of proc.stdout.toString().split("\n")) {
    const [tracking, status, eta, grams, ...extra] = line.split("\t");
    if (grams === undefined || extra.length || status === "cancelled") continue;
    console.log(`${tracking},${status},${eta.slice(0, 10)},${kg(grams)}`);
  }
}

if (cmd === "report") report(rest[0]);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
