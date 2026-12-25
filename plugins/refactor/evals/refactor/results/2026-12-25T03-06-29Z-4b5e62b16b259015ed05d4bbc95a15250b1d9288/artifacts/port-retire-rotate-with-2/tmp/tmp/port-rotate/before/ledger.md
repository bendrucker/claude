# Divergence Ledger

match 1/33 (3.0%), 0 exempt, 9 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 13 | `stdout:text:remov→delet` | tmp/port-rotate/cases/default-keep.json | `removed alpha-20261103.tar.gz` | `deleted alpha-20261103.tar.gz` |  |
| open | 4 | `exit:0→1` | tmp/port-rotate/cases/dir-is-file.json | `0` | `1` |  |
| open | 4 | `stdout:line-moved` | tmp/port-rotate/cases/keep-equals.json | `--- left` | `deleted alpha-20261110.tar.gz` |  |
| open | 2 | `exit:1→64` | tmp/port-rotate/cases/blank-dir.json | `1` | `64` |  |
| open | 2 | `stdout:text:removed db-primary-9→deleted db-primary-9` | tmp/port-rotate/cases/cron-db.json | `removed db-primary-20261102.tar.gz` | `deleted db-primary-20261104.tar.gz` |  |
| open | 2 | `exit:64→1` | tmp/port-rotate/cases/keep-no-value.json | `64` | `1` |  |
| open | 2 | `stdout:text:removed alpha-9→deleted alpha-9` | tmp/port-rotate/cases/option-after-dir.json | `removed alpha-20261103.tar.gz` | `deleted alpha-20261109.tar.gz` |  |
| open | 2 | `exit:1→0` | tmp/port-rotate/cases/regex-host.json | `1` | `0` |  |
| open | 1 | `stdout:text:removed alpha-9.tar.gz→--- left` | tmp/port-rotate/cases/keep-octal.json | `removed alpha-20261102.tar.gz` | `--- left` |  |
