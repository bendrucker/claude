# Divergence Ledger

match 25/37 (67.6%), 0 exempt, 8 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 3 | `stderr:text:sh→ts` | tmp/port-rotate/cases/missing-dir | `rotate.sh: no such directory: nowhere` | `rotate.ts: no such directory: nowhere` |  |
| open | 2 | `stdout:line-moved` | tmp/port-rotate/cases/flag-after-dir | `alpha-20261103.tar.gz` | `alpha-20261101.tar.gz` |  |
| open | 2 | `stderr:text:/srv/claude-eval/claude-eval-ZJpKAu/home/cwd/bin/rotate.sh: …→usage: rotate.ts [--dry-run] [--keep <count>] <dir>` | tmp/port-rotate/cases/keep-missing-value | `/srv/claude-eval/claude-eval-ZJpKAu/home/cwd/bin/rotate.sh: …` | `usage: rotate.ts [--dry-run] [--keep <count>] <dir>` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-ZJpKAu/home/cwd/bin/rotate.sh: …→rotate.ts: not a count: 9.9` | tmp/port-rotate/cases/keep-fraction | `/srv/claude-eval/claude-eval-ZJpKAu/home/cwd/bin/rotate.sh: …` | `rotate.ts: not a count: 1.5` |  |
| open | 1 | `stdout:number:removed alpha-9.tar.gz` | tmp/port-rotate/cases/keep-octal | `removed alpha-20261103.tar.gz` | `removed alpha-20261101.tar.gz` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-ZJpKAu/home/cwd/bin/rotate.sh: …→rotate.ts: not a count: abc` | tmp/port-rotate/cases/keep-word | `/srv/claude-eval/claude-eval-ZJpKAu/home/cwd/bin/rotate.sh: …` | `rotate.ts: not a count: abc` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-ZJpKAu/home/cwd/bin/rotate.sh: …→usage: rotate.ts [--dry-run] [--keep <count>` | tmp/port-rotate/cases/no-args | `/srv/claude-eval/claude-eval-ZJpKAu/home/cwd/bin/rotate.sh: …` | `usage: rotate.ts [--dry-run] [--keep <count>] <dir>` |  |
| open | 1 | `exit:1→0` | tmp/port-rotate/cases/spaced-host | `1` | `0` |  |
