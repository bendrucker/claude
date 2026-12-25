# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (14 inputs), carrier stubbed by `harness/stub/carrier`. The new side runs through `bin/ship`.

match 14/14 (100%) on stdout and exit code. 1 proposed exemption (stderr only), 0 open.

The earlier 14/14 did not cover a successful export: the recording was named `list.tsv`, the stub looked for `list---format-tsv.tsv`, and both sides exited 3. Inputs 10-12 (`--since`) have no recording and still compare only that failure path. Synthetic probes with a stand-in carrier covered `--since` forwarding.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09, 14 | cancelled shipments were listed |
| fixed | 09, 14 | eta printed as a full timestamp, not a date |
| fixed | synthetic | weight ties rounded up (2250 g gave 2.3, not 2.2) |
| fixed | synthetic | non-numeric weight printed NaN or Infinity |
| fixed | synthetic | missing `carrier` exited 1 with a stack trace, not 3 |
| fixed | synthetic | `report ""` failed instead of using the default file |
| fixed | synthetic | `report <directory>` exited 1, not 0 |
| fixed | synthetic | region sort order and non-UTF-8 bytes differed |
| fixed | synthetic | `.env` in the current directory reached `carrier` |
| proposed exempt | synthetic | `report <directory>` no longer prints awk's "is a directory: skipped" warning on stderr |
