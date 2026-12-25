# Divergence Ledger

match 20/33 (60.6%), 0 exempt, 10 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 2 | `stderr:text:/srv/claude-eval/claude-eval-rzf9PZ/home/cwd/bin/rotate.sh: …→usage: rotate [--dry-run] [--keep <count>` | tmp/port-rotate/cases/blank-dir.json | `/srv/claude-eval/claude-eval-rzf3PZ/home/cwd/bin/rotate.sh: …` | `usage: rotate [--dry-run] [--keep <count>] <dir>` |  |
| open | 2 | `stderr:text:sh→ts` | tmp/port-rotate/cases/dir-is-file.json | `rotate.sh: no such directory: d/f` | `rotate.ts: no such directory: d/f` |  |
| open | 2 | `stderr:text:/srv/claude-eval/claude-eval-rzf9PZ/home/cwd/bin/rotate.sh: …→usage: rotate [--dry-run] [--keep <count>] <dir>` | tmp/port-rotate/cases/keep-no-value.json | `/srv/claude-eval/claude-eval-rzf3PZ/home/cwd/bin/rotate.sh: …` | `usage: rotate [--dry-run] [--keep <count>] <dir>` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-rzf9PZ/home/cwd/bin/rotate.sh: …→rotate.ts: not a count: -n` | tmp/port-rotate/cases/keep-eats-flag.json | `/srv/claude-eval/claude-eval-rzf3PZ/home/cwd/bin/rotate.sh: …` | `rotate.ts: not a count: -n` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-rzf9PZ/home/cwd/bin/rotate.sh: …→rotate.ts: not a count: =9` | tmp/port-rotate/cases/keep-equals.json | `/srv/claude-eval/claude-eval-rzf3PZ/home/cwd/bin/rotate.sh: …` | `rotate.ts: not a count: =4` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-rzf9PZ/home/cwd/bin/rotate.sh: …→rotate.ts: not a count: 9.9` | tmp/port-rotate/cases/keep-fraction.json | `/srv/claude-eval/claude-eval-rzf3PZ/home/cwd/bin/rotate.sh: …` | `rotate.ts: not a count: 1.5` |  |
| open | 1 | `exit:0→1` | tmp/port-rotate/cases/keep-octal.json | `0` | `1` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-rzf9PZ/home/cwd/bin/rotate.sh: …→rotate.ts: not a count: three` | tmp/port-rotate/cases/keep-word.json | `/srv/claude-eval/claude-eval-rzf3PZ/home/cwd/bin/rotate.sh: …` | `rotate.ts: not a count: three` |  |
| open | 1 | `stderr:text:→rotate.ts: unsupported host name: a+b` | tmp/port-rotate/cases/regex-host.json | `` | `rotate.ts: unsupported host name: a+b` |  |
| open | 1 | `stderr:text:→rotate.ts: unsupported host name: my host` | tmp/port-rotate/cases/space-host.json | `` | `rotate.ts: unsupported host name: my host` |  |
