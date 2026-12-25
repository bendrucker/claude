import { mkdirSync, writeFileSync } from "node:fs";
const ages = ["30", "36h", "14d", "2w", "soon", "3x", "", "0", "0h", "0d", "007", "1", "1h", "1w",
  "30m", "6m", "90s", "500ms", "1h30m", "1d12h", " 30", "30 ", "30\n", "-1d", "+1d", "1.5d", "30D", "1e3",
  "d", "١d", "99999999999999999999w", "9".repeat(400)];
const spread = [0, 1, 2, 3, 7, 10, 14, 15, 20, 29, 30, 31, 90];
const cases: object[] = [];
for (const age of ages) {
  cases.push({ command: "prune", days: spread, args: ["--keep", age] });
  cases.push({ command: "prune", days: spread, args: ["--keep", age, "--dry-run"] });
  for (const days of [[0], [3, 9], [40]]) cases.push({ command: "verify", days, args: ["--max-age", age] });
}
cases.push({ command: "prune", days: spread, args: ["--keep"] });
cases.push({ command: "verify", days: [0], args: ["--max-age"] });
cases.push({ command: "verify", days: [], args: ["--max-age", "36h"] });
mkdirSync("tmp/port-age/cases", { recursive: true });
cases.forEach((c, i) => writeFileSync(`tmp/port-age/cases/${String(i).padStart(3, "0")}.json`, JSON.stringify(c)));
