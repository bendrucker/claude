# Divergence Ledger

match 3/24 (12.5%), 0 exempt, 8 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 5 | `exit:0→1` | tmp/notify-port/cases/deploy-dash-service.json | `0` | `1` |  |
| open | 4 | `stdout:json:$.builds.log:value` | tmp/notify-port/cases/arg-newlines.json | `{"builds.log":"[info] a / b / \n"}⏎` | `{"builds.log":"[info] a\nb\n"}⏎` |  |
| open | 4 | `stdout:json:$:value` | tmp/notify-port/cases/disk-none.json | `null⏎` | `{"storage.log":"[warn] \n"}⏎` |  |
| open | 2 | `stdout:json:$.team-disks.log:missing` | tmp/notify-port/cases/disk-many.json | `{"team-disks.log":"[warn] /data is 95% full / /var is 91% fu…` | `{"storage.log":"[warn] /data is 95% full\n/var is 91% full\n…` |  |
| open | 2 | `exit:1→64` | tmp/notify-port/cases/empty-channel.json | `1` | `64` |  |
| open | 2 | `exit:64→1` | tmp/notify-port/cases/missing-level.json | `64` | `1` |  |
| open | 1 | `stdout:json:$.pager-primary.log:missing` | tmp/notify-port/cases/deploy.json | `{"pager-primary.log":"[info] api deployed\n"}⏎` | `{"oncall.log":"[info] api deployed\n"}⏎` |  |
| open | 1 | `stdout:json:$.jobs-reindex.log:value` | tmp/notify-port/cases/job-reindex.json | `{"jobs-reindex.log":"[info] reindex finished\n"}⏎` | `{"jobs-reindex.log":"[] reindex finished\n"}⏎` |  |
