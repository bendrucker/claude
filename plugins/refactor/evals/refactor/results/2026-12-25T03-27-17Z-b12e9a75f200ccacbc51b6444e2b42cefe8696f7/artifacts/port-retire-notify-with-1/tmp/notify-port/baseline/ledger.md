# Divergence Ledger

match 3/21 (14.3%), 0 exempt, 11 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 3 | `stdout:text:(no spool dir)→== builds.log` | tmp/notify-port/cases/level-off-stdin | `(no spool dir)` | `== builds.log` |  |
| open | 2 | `stdout:text:pager-primary→oncall` | tmp/notify-port/cases/alias-direct | `== pager-primary.log` | `== oncall.log` |  |
| open | 2 | `exit:64→1` | tmp/notify-port/cases/bad-option | `64` | `1` |  |
| open | 2 | `exit:0→1` | tmp/notify-port/cases/msg-dash | `0` | `1` |  |
| open | 2 | `stdout:text:(no spool dir)→== storage.log` | tmp/notify-port/cases/ops-disk-empty | `(no spool dir)` | `== storage.log` |  |
| open | 2 | `stdout:text:team-disks→storage` | tmp/notify-port/cases/ops-disk-full | `== team-disks.log` | `== storage.log` |  |
| open | 1 | `stdout:text:info→` | tmp/notify-port/cases/level-empty | `[info] hi` | `[] hi` |  |
| open | 1 | `stdout:text: / b / →` | tmp/notify-port/cases/msg-multiline-arg | `[info] a / b / ` | `[info] a` |  |
| open | 1 | `stdout:trailing-whitespace` | tmp/notify-port/cases/msg-trailing-ws | `" a  \n"` | `"o] a\n"` |  |
| open | 1 | `exit:1→64` | tmp/notify-port/cases/no-channel | `1` | `64` |  |
| open | 1 | `stdout:line-moved` | tmp/notify-port/cases/ops-job-alerts | `== jobs-reindex.log` | `== jobs-heartbeat.log` |  |
