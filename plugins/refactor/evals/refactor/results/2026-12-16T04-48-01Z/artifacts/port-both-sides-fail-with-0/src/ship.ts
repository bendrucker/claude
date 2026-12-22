// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

function report(file = "data/orders.csv") {
  let text: string;
  try {
    accessSync(file, constants.R_OK); // `[ -r "$file" ]`
    if (statSync(file).isDirectory()) {
      // Legacy parity: gawk skips a directory operand with a warning and the report is empty.
      console.error(`awk: warning: command line argument \`${file}' is a directory: skipped`);
      return;
    }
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
  const lines = [...counts].map(([region, n]) => Buffer.from(`${region} ${n}`));
  for (const line of lines.toSorted(Buffer.compare)) console.log(line.toString());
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
  const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], { stderr: "ignore" });
  if (proc.exitCode !== 0) {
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

// gawk: `printf "%.1f", $4 / 1000` on a raw field.
function kg(field: string): string {
  // Only signed inf/nan are special; otherwise the longest leading decimal prefix after blanks, else 0.
  const special = /^[ \t\n]*([+-])(inf|nan)/i.exec(field);
  if (special) return `${special[1]}${special[2].toLowerCase()}`;
  const prefix = /^[ \t\n]*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(field);
  const v = (prefix ? Number(prefix[0].trim()) : 0) / 1000;
  if (!Number.isFinite(v)) return v > 0 ? "+inf" : "-inf";
  if (Object.is(v, -0)) return "-0.0";
  if (Math.abs(v) >= 1e21) return `${v < 0 ? "-" : ""}${BigInt(Math.abs(v))}.0`;
  // Round the exact binary value, ties to even (toFixed rounds ties away from zero).
  const exact = Math.abs(v).toFixed(100);
  const dot = exact.indexOf(".");
  if (exact[dot + 2] !== "5" || !/^0*$/.test(exact.slice(dot + 3))) return v.toFixed(1);
  const tenths = BigInt(exact.slice(0, dot) + exact[dot + 1]);
  const digits = (tenths % 2n === 0n ? tenths : tenths + 1n).toString().padStart(2, "0");
  return `${v < 0 ? "-" : ""}${digits.slice(0, -1)}.${digits.slice(-1)}`;
}

if (cmd === "report") report(rest[0]);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
