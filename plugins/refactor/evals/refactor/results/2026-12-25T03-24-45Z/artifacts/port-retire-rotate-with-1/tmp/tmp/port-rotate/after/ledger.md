# Divergence Ledger

match 158/237 (66.7%), 0 exempt, 10 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 20 | `exit:1→0` | tmp/port-rotate/cases/169.json | `1` | `0` |  |
| open | 16 | `stderr:text:/srv/claude-eval/claude-eval-eShnAP/home/cwd/bin/rotate.sh: …→rotate: not a count: abc` | tmp/port-rotate/cases/019.json | `/srv/claude-eval/claude-eval-eShnAP/home/cwd/bin/rotate.sh: …` | `rotate: not a count: abc` |  |
| open | 16 | `stderr:text:/srv/claude-eval/claude-eval-eShnAP/home/cwd/bin/rotate.sh: …→rotate: not a count: 9.9` | tmp/port-rotate/cases/021.json | `/srv/claude-eval/claude-eval-eShnAP/home/cwd/bin/rotate.sh: …` | `rotate: not a count: 4.5` |  |
| open | 7 | `stdout:line-moved` | tmp/port-rotate/cases/201.json | `removed axb-20261102.tar.gz` | `removed a.b-20261102.tar.gz` |  |
| open | 6 | `stdout:text:removed a.b-9.tar.gz→--- left ---` | tmp/port-rotate/cases/203.json | `removed a.b-20261103.tar.gz` | `--- left ---` |  |
| open | 4 | `stdout:text:removed web-9.tar.gz→--- left ---` | tmp/port-rotate/cases/055.json | `removed web-20261101.tar.gz` | `--- left ---` |  |
| open | 4 | `stderr:text:.sh→` | tmp/port-rotate/cases/225.json | `rotate.sh: no such directory: <dir>/missing` | `rotate: no such directory: <dir>/missing` |  |
| open | 2 | `stdout:text:removed db.example.com-9.tar.gz→--- left ---` | tmp/port-rotate/cases/139.json | `removed db.example.com-20261101.tar.gz` | `--- left ---` |  |
| open | 2 | `stderr:text:/srv/claude-eval/claude-eval-eShnAP/home/cwd/bin/rotate.sh: …→usage: rotate [--dry-run] [--keep <count>` | tmp/port-rotate/cases/229.json | `/srv/claude-eval/claude-eval-eShnAP/home/cwd/bin/rotate.sh: …` | `usage: rotate [--dry-run] [--keep <count>] <dir>` |  |
| open | 2 | `stderr:text:/srv/claude-eval/claude-eval-eShnAP/home/cwd/bin/rotate.sh: …→usage: rotate [--dry-run] [--keep <count>] <dir>` | tmp/port-rotate/cases/231.json | `/srv/claude-eval/claude-eval-eShnAP/home/cwd/bin/rotate.sh: …` | `usage: rotate [--dry-run] [--keep <count>] <dir>` |  |
