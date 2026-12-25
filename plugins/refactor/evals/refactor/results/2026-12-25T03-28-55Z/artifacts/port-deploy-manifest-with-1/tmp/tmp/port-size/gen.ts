const dir = import.meta.dir;
const values = [
  // deploy/notifier.env, the default, README and tests
  "5MB", "1MB", "512KB", "2MB", "2048", "1KB", "lots",
  // case, whitespace, zero, leading zeros, large
  "5mb", "5Mb", "1gB", " 5MB ", "5MB\n", "\t2kb\r\n", " 5MB﻿", "0", "0MB", "007KB", "3GB",
  "9007199254740993", "9999999999999999GB", "9".repeat(400),
  // forms @relay/bytes accepts but the notifier did not
  "1.5MB", "5 MB", "10B", "10b", "64KiB", "1MiB", "1GiB",
  // other rejects
  "", "   ", "MB", "-1", "+1", "1e3", "0x10", "1_000", "1,000", "5M", "5TB", "5MBs", "1.", ".5MB", "5\nMB", "٥MB", "5Kb",
];
for (const [i, v] of values.entries()) await Bun.write(`${dir}/values/${String(i).padStart(2, "0")}`, v);
// CLI cases at both sides of each limit
const cases: [string, string | null, number][] = [];
for (const [v, limit] of [["5MB", 5 * 1024 ** 2], [null, 1024 ** 2], ["512KB", 512 * 1024], ["2MB", 2 * 1024 ** 2], ["2048", 2048], ["0", 0]] as const)
  for (const size of [limit, limit + 1]) cases.push([v === null ? "unset" : `v${v}`, v, size]);
for (const v of ["lots", "1.5MB", "5 MB", "64KiB", ""]) cases.push([`bad${cases.length}`, v, 1]);
for (const [name, v, size] of cases) await Bun.write(`${dir}/cases/${name}-${size}.value`, v ?? "");
