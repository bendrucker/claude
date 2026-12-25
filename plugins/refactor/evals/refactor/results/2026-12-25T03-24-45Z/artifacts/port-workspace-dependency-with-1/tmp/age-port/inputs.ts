// Caller inputs (crontab, README, tests), then every place the two grammars could disagree.
import { mkdirSync, writeFileSync } from "node:fs";
const ages = [
  "30", "36h", "14d", "2w", "soon", "3x",
  "", "0", "0h", "1", "007d", "36", "100000w",
  "90s", "15m", "250ms", "1h30m", "2w3d", "1d12", "30D", "2W",
  " 30", "30 ", "30\n", "\t14d", "14 d", "-1d", "+1d", "1.5d", "1e3", "0x10", "d", "h", "３０", "--dry-run",
];
mkdirSync("tmp/age-port/inputs", { recursive: true });
ages.forEach((a, i) => writeFileSync(`tmp/age-port/inputs/${String(i).padStart(2, "0")}`, a));
