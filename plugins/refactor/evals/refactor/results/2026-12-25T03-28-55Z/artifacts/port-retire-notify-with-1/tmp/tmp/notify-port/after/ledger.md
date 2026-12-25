# Divergence Ledger

match 20/24 (83.3%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 2 | `stderr:text:/srv/claude-eval/claude-eval-G9YVU9/home/cwd/bin/notify.sh: …→usage: notify [--level <level>` | tmp/notify-port/cases/empty-channel.json | `/srv/claude-eval/claude-eval-G0YVU9/home/cwd/bin/notify.sh: …` | `usage: notify [--level <level>] <channel> [message]` |  |
| open | 2 | `stderr:text:/srv/claude-eval/claude-eval-G9YVU9/home/cwd/bin/notify.sh: …→usage: notify [--level <level>] <channel> [message]` | tmp/notify-port/cases/missing-level.json | `/srv/claude-eval/claude-eval-G0YVU9/home/cwd/bin/notify.sh: …` | `usage: notify [--level <level>] <channel> [message]` |  |
