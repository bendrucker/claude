# Divergence Ledger

match 18/21 (85.7%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 2 | `stderr:text:/srv/claude-eval/claude-eval-9bagqW/home/cwd/tmp/notify-port…→usage: notify [--level <level>] <channel> [message]` | tmp/notify-port/cases/bad-option | `/srv/claude-eval/claude-eval-9bagqW/home/cwd/tmp/notify-port…` | `usage: notify [--level <level>] <channel> [message]` | proposed exemption, awaiting sign-off: usage-error path only, no ops/ script reaches it |
| open | 1 | `exit:1→64` | tmp/notify-port/cases/no-channel | `1` | `64` | proposed exemption, awaiting sign-off: usage-error path only, no ops/ script reaches it |
