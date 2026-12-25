# bin/export.sh -> src/export.ts

Oracle: bin/export.sh with gawk. Real inputs: data/october.csv (1/1 match). No callers of the script found in the repo.
Generated: 152 inputs (including the real one) x 12 flag sets. 11 sets match on exit code and stdout/stderr;
the `\q` set matches on stdout and differs on stderr (row 4).

| # | Input | Old | New | Status |
| - | ----- | --- | --- | ------ |
| 1 | a directory as the file | exit 0, header only, awk warning | exit 1, `cannot read` | proposed |
| 2 | filename shaped like `a=b.csv` | header only (awk reads it as a variable assignment) | reads the file | proposed |
| 3 | amount `+inf` / `+nan` (also `-`) | prints inf / nan | counts as 0 | proposed |
| 4 | unknown escape such as `\q` in a flag | gawk warning on stderr | no warning | proposed |
| 5 | `--sep` / `--currency` as last argument | exit 1, bash `unbound variable` | exit 1, `export: missing value ...` | proposed |
| 6 | non-ASCII output | bytes preserved | was double-encoded | fixed |
