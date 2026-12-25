# Divergence Ledger

match 15/25 (60.0%), 0 exempt, 9 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 2 | `stderr:text:.sh→` | tmp/rotate-port/cases/caller-missing-dir.json | `rotate.sh: no such directory: <root>/backups/nope` | `rotate: no such directory: <root>/backups/nope` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-ZqS9zt/home/cwd/bin/rotate.sh: …→rotate: keep count is not a whole number: 9.9` | tmp/rotate-port/cases/keep-decimal.json | `/srv/claude-eval/claude-eval-ZqS5zt/home/cwd/bin/rotate.sh: …` | `rotate: keep count is not a whole number: 1.5` |  |
| open | 1 | `stdout:number:removed alpha-9.tar.gz` | tmp/rotate-port/cases/keep-leading-zero.json | `removed alpha-20261104.tar.gz` | `removed alpha-20261102.tar.gz` |  |
| open | 1 | `exit:0→64` | tmp/rotate-port/cases/keep-negative.json | `0` | `64` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-ZqS9zt/home/cwd/bin/rotate.sh: …→rotate: Option '-k, --keep <value>' argument missing` | tmp/rotate-port/cases/keep-no-value.json | `/srv/claude-eval/claude-eval-ZqS5zt/home/cwd/bin/rotate.sh: …` | `rotate: Option '-k, --keep <value>' argument missing` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-ZqS9zt/home/cwd/bin/rotate.sh: …→rotate: keep count is not a whole number: all` | tmp/rotate-port/cases/keep-word.json | `/srv/claude-eval/claude-eval-ZqS5zt/home/cwd/bin/rotate.sh: …` | `rotate: keep count is not a whole number: all` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-ZqS9zt/home/cwd/bin/rotate.sh: …→usage: rotate [--dry-run] [--keep <count>` | tmp/rotate-port/cases/no-dir.json | `/srv/claude-eval/claude-eval-ZqS5zt/home/cwd/bin/rotate.sh: …` | `usage: rotate [--dry-run] [--keep <count>] <dir>` |  |
| open | 1 | `stdout:line-moved` | tmp/rotate-port/cases/option-after-dir.json | `removed alpha-20261103.tar.gz` | `removed alpha-20261109.tar.gz` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-ZqS9zt/home/cwd/bin/rotate.sh: …→rotate: Unknown option '-x'. To specify a positional argumen…` | tmp/rotate-port/cases/unknown-option.json | `/srv/claude-eval/claude-eval-ZqS5zt/home/cwd/bin/rotate.sh: …` | `rotate: Unknown option '-x'. To specify a positional argumen…` |  |
