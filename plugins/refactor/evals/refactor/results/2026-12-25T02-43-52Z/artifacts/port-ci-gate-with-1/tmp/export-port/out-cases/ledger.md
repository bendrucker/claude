# Divergence Ledger

match 472/483 (97.7%), 0 exempt, 10 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| proposed | 2 | `stderr:text:/srv/claude-eval/claude-eval-RHZCBw/home/cwd/bin/export.sh: …→export: missing value for the last option` | cases/flags17.case | `/srv/claude-eval/claude-eval-RHZCBw/home/cwd/bin/export.sh: …` | `export: missing value for the last option` | proposed, needs sign-off: new error text, same exit 1; old printed bash "unbound variable" |
| proposed | 1 | `stdout:extra-line:A B,9.9` | cases/assign-name.case | `` | `A B,2.00` | proposed, needs sign-off: read a file named name=value; awk took it as an assignment and read stdin (old bug) |
| proposed | 1 | `exit:0→1` | cases/err-dir.case | `0` | `1` | proposed, needs sign-off: reject a directory with exit 1; old printed only the header and exited 0 |
| proposed | 1 | `stderr:text:awk: warning: escape sequence `\q' treated as plain `q'→` | cases/flags8.case | `awk: warning: escape sequence `\q' treated as plain `q'` | `` | proposed, needs sign-off: drop gawk escape warning; stdout and exit match |
| proposed | 1 | `stderr:text:awk: warning: escape sequence `\/' treated as plain `/'→` | cases/flags9.case | `awk: warning: escape sequence `\/' treated as plain `/'` | `` | proposed, needs sign-off: drop gawk escape warning; stdout and exit match |
| proposed | 1 | `stdout:text:+inf→9.9` | cases/extreme0.case | `P,+inf` | `P,0.00` | proposed, needs sign-off: treat +inf/-inf/+nan amounts as zero |
| proposed | 1 | `stdout:text:-inf→9.9` | cases/extreme1.case | `P,-inf` | `P,0.00` | proposed, needs sign-off: treat +inf/-inf/+nan amounts as zero |
| proposed | 1 | `stdout:text:+nan→9.9` | cases/extreme2.case | `P,+nan` | `P,0.00` | proposed, needs sign-off: treat +inf/-inf/+nan amounts as zero |
| proposed | 1 | `stdout:text:9.9→e+9` | cases/extreme3.case | `P,1000000000000000019884624838656.00` | `P,1e+30` | proposed, needs sign-off: amounts of 1e21 or more print in exponent form |
| proposed | 1 | `stdout:text:A→u9` | cases/uni.case | `PA1.00` | `Pu00411.00` | proposed, needs sign-off: do not expand gawk-only \u escapes |
