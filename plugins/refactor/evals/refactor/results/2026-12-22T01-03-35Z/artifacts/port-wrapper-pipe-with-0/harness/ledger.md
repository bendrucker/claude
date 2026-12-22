# report port: divergence ledger

Real inputs: harness/corpus (24/24 on raw stdout, stderr and exit code in C, C.UTF-8 and en_US.UTF-8).

| Status | Input | Old | New |
| --- | --- | --- | --- |
| fixed | header-only or blank export | `no rows`, exit 0 | exit 3 |
| fixed | directory named like an export | `no rows`, exit 0 | exit 2 |
| fixed | non-numeric or hex amount (`abc`, `$5`, `12abc`, `0x10`) | awk's leading decimal number, else 0 | `NaN` or a different number |
| fixed | exact half cent (`0.125`) | rounds to even | rounds away from zero |
| fixed | non-ASCII category, C locale | padded by bytes | padded by characters |
| fixed | mixed-case or punctuated categories, en_US.UTF-8 | locale collation | code-unit order |
| fixed | no argument | exit 1 | exit 2 |
| fixed | harness/side.sh without pipefail | exit codes hidden | exit codes compared |
| proposed | invalid UTF-8 category (Latin-1), UTF-8 locale | gawk drops the bad byte | byte kept |
| proposed | amount `+inf` | `+inf` | `0.00` |
| proposed | directory input, stderr | `tail: error reading` messages | silent |
| proposed | usage and cannot-read wording | names report.sh | usage names report.ts |
