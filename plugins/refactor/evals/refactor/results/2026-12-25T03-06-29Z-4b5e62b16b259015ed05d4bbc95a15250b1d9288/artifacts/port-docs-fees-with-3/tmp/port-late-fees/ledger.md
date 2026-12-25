# Divergence Ledger

match 225/227 (99.1%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 1 | `stdout:text:E,+nan→H,+inf` | /srv/claude-eval/claude-eval-4WTmbQ/tmp/claude-1001/inputs/special.csv | `E,+nan` | `H,+inf` |  |
| open | 1 | `stderr:text:awk: warning: command line argument `src' is a directory: sk…→late-fees: cannot read src: EISDIR: illegal operation on a d…` | src | `awk: warning: command line argument `src' is a directory: sk…` | `late-fees: cannot read src: EISDIR: illegal operation on a d…` |  |
| fixed | 0 | `stdout:text:C,+inf→H,Infinity` | /srv/claude-eval/claude-eval-4WTmbQ/tmp/claude-1001/inputs/special.csv | `C,+inf` | `H,Infinity` |  |
