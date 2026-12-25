# Divergence Ledger

match 7/66 (10.6%), 0 exempt, 9 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 22 | `stdout:text:remov→delet` | tmp/port-rotate/cases/cron-held.json | `removed web-20261105.tar.gz` | `deleted web-20261105.tar.gz` |  |
| open | 13 | `exit:0→1` | tmp/port-rotate/cases/cron-missing.json | `0` | `1` |  |
| open | 8 | `stdout:line-moved` | tmp/port-rotate/cases/form-09.json | `--- remaining` | `deleted web-20261109.tar.gz` |  |
| open | 5 | `stdout:text:removed web-9→deleted web-9` | tmp/port-rotate/cases/edge-held.json | `removed web-20261102.tar.gz` | `deleted web-20261109.tar.gz` |  |
| open | 4 | `stdout:text:removed Z→deleted db-primary` | tmp/port-rotate/cases/cron-mixed.json | `removed Z-20261105.tar.gz` | `deleted db-primary-20261105.tar.gz` |  |
| open | 3 | `exit:1→64` | tmp/port-rotate/cases/form-00.json | `1` | `64` |  |
| open | 2 | `exit:64→1` | tmp/port-rotate/cases/form-18.json | `64` | `1` |  |
| open | 1 | `stdout:text:removed Z-9→deleted db-primary-9` | tmp/port-rotate/cases/edge-mixed.json | `removed Z-20261102.tar.gz` | `deleted db-primary-20261109.tar.gz` |  |
| open | 1 | `stderr:text:/srv/claude-eval/claude-eval-9o9mdV/home/cwd/bin/rotate.sh: …→` | tmp/port-rotate/cases/form-13.json | `/srv/claude-eval/claude-eval-2o8mdV/home/cwd/bin/rotate.sh: …` | `` |  |
