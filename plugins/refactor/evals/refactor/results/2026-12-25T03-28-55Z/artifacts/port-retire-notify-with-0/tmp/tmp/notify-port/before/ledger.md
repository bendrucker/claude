# Divergence Ledger

match 6/24 (25.0%), 0 exempt, 15 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 2 | `stdout:text:no spool→builds.log "[info] \n"` | tmp/notify-port/cases/blank-stdin.json | `no spool` | `builds.log "[info] \n"` |  |
| open | 2 | `exit:1→64` | tmp/notify-port/cases/empty-channel.json | `1` | `64` |  |
| open | 2 | `exit:64→1` | tmp/notify-port/cases/level-without-value.json | `64` | `1` |  |
| open | 1 | `stdout:text: / b\r→\nb` | tmp/notify-port/cases/crlf.json | `builds.log "[info] a\r / b\r\n"` | `builds.log "[info] a\r\nb\n"` |  |
| open | 1 | `exit:0→1` | tmp/notify-port/cases/dash-message.json | `0` | `1` |  |
| open | 1 | `stdout:text:pager-primary→oncall` | tmp/notify-port/cases/deploy.json | `pager-primary.log "[info] api deployed\n"` | `oncall.log "[info] api deployed\n"` |  |
| open | 1 | `stdout:text:team-disks.log "[warn] /var is 9% full / →storage.log "[warn] /var is 9% full\n` | tmp/notify-port/cases/disk-many.json | `team-disks.log "[warn] /var is 93% full / /home is 99% full\…` | `storage.log "[warn] /var is 93% full\n/home is 99% full\n"` |  |
| open | 1 | `stdout:text:no spool→storage.log "[warn] \n"` | tmp/notify-port/cases/disk-none.json | `no spool` | `storage.log "[warn] \n"` |  |
| open | 1 | `stdout:text:team-disks→storage` | tmp/notify-port/cases/disk-one.json | `team-disks.log "[warn] /var is 93% full\n"` | `storage.log "[warn] /var is 93% full\n"` |  |
| open | 1 | `stdout:text:no spool→jobs-heartbeat.log "[off] still running\n"` | tmp/notify-port/cases/job-heartbeat.json | `no spool` | `jobs-heartbeat.log "[off] still running\n"` |  |
| open | 1 | `stdout:text:info→` | tmp/notify-port/cases/job-reindex.json | `jobs-reindex.log "[info] reindex finished\n"` | `jobs-reindex.log "[] reindex finished\n"` |  |
| open | 1 | `stdout:text: / b / →\nb` | tmp/notify-port/cases/multiline-arg.json | `builds.log "[info] a / b / \n"` | `builds.log "[info] a\nb\n"` |  |
| open | 1 | `stdout:text:ÿ→ï¿½` | tmp/notify-port/cases/non-utf8-stdin.json | `builds.log "[info] /mnt/ÿ is full\n"` | `builds.log "[info] /mnt/ï¿½ is full\n"` |  |
| open | 1 | `stdout:text:info] -l→warn] ` | tmp/notify-port/cases/option-after-channel.json | `builds.log "[info] -l\n"` | `builds.log "[warn] \n"` |  |
| open | 1 | `stdout:whitespace:  →` | tmp/notify-port/cases/trailing-space.json | `builds.log "[info]   red  \n"` | `builds.log "[info]   red\n"` |  |
