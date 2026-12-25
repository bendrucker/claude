# Divergence Ledger

match 43/67 (64.2%), 0 exempt, 9 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 13 | `stderr:text:.sh→` | tmp/port-rotate/cases/cron-missing.json | `rotate.sh: no such directory: nope` | `rotate: no such directory: nope` |  |
| open | 3 | `stderr:text:/srv/claude-eval/claude-eval-9o9mdV/home/cwd/bin/rotate.sh: …→usage: rotate [--dry-run] [--keep <count>` | tmp/port-rotate/cases/form-00.json | `/srv/claude-eval/claude-eval-2o8mdV/home/cwd/bin/rotate.sh: …` | `usage: rotate [--dry-run] [--keep <count>] <dir>` |  |
| open | 2 | `stderr:text:/srv/claude-eval/claude-eval-9o9mdV/home/cwd/bin/rotate.sh: …→usage: rotate [--dry-run] [--keep <count>] <dir>` | tmp/port-rotate/cases/form-18.json | `/srv/claude-eval/claude-eval-2o8mdV/home/cwd/bin/rotate.sh: …` | `usage: rotate [--dry-run] [--keep <count>] <dir>` |  |
| open | 1 | `stderr:text:rm: cannot remove 'web-9.tar.gz': Is a directory→9 \|   return decorateSystemError(@makeErrorWithCode(9, conte…` | tmp/port-rotate/cases/dir-named-like-archive.json | `rm: cannot remove 'web-20261101.tar.gz': Is a directory` | `57 \|   return decorateSystemError(@makeErrorWithCode(319, co…` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-9o9mdV/home/cwd/bin/rotate.sh: …→rotate: keep count is not an integer: abc` | tmp/port-rotate/cases/form-09.json | `/srv/claude-eval/claude-eval-2o8mdV/home/cwd/bin/rotate.sh: …` | `rotate: keep count is not an integer: abc` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-9o9mdV/home/cwd/bin/rotate.sh: …→rotate: keep count is not an integer: 9.9` | tmp/port-rotate/cases/form-11.json | `/srv/claude-eval/claude-eval-2o8mdV/home/cwd/bin/rotate.sh: …` | `rotate: keep count is not an integer: 1.5` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-9o9mdV/home/cwd/bin/rotate.sh: …→rotate: keep count is not an integer: 9x9` | tmp/port-rotate/cases/form-12.json | `/srv/claude-eval/claude-eval-2o8mdV/home/cwd/bin/rotate.sh: …` | `rotate: keep count is not an integer: 0x2` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-9o9mdV/home/cwd/bin/rotate.sh: …→rotate: keep count is not an integer: 9e9` | tmp/port-rotate/cases/form-13.json | `/srv/claude-eval/claude-eval-2o8mdV/home/cwd/bin/rotate.sh: …` | `rotate: keep count is not an integer: 1e1` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-9o9mdV/home/cwd/bin/rotate.sh: …→rotate: keep count is not an integer: =9` | tmp/port-rotate/cases/form-16.json | `/srv/claude-eval/claude-eval-2o8mdV/home/cwd/bin/rotate.sh: …` | `rotate: keep count is not an integer: =4` |  |
