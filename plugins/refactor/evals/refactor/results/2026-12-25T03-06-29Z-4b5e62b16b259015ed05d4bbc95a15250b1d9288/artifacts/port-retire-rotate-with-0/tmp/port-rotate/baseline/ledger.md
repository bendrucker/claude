# Divergence Ledger

match 2/34 (5.9%), 0 exempt, 10 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 15 | `stdout:text:removed alph→deleted bet` | tmp/port-rotate/cases/cron | `removed alpha-20261105.tar.gz` | `deleted beta-20261105.tar.gz` |  |
| open | 5 | `stdout:line-moved` | tmp/port-rotate/cases/keep-fraction | `--- left` | `deleted beta-20261108.tar.gz` |  |
| open | 4 | `exit:0→1` | tmp/port-rotate/cases/keep-negative | `0` | `1` |  |
| open | 2 | `exit:64→1` | tmp/port-rotate/cases/keep-missing-value | `64` | `1` |  |
| open | 1 | `stdout:text:removed a→deleted b` | tmp/port-rotate/cases/dotted-hosts | `removed a.example.com-20261105.tar.gz` | `deleted b.example.com-20261105.tar.gz` |  |
| open | 1 | `stdout:text:removed alpha-9→deleted beta-9` | tmp/port-rotate/cases/edge | `removed alpha-20261102.tar.gz` | `deleted beta-20261109.tar.gz` |  |
| open | 1 | `stdout:text:removed db-9-9→deleted db-9-9` | tmp/port-rotate/cases/hyphen-hosts | `removed db-1-20261105.tar.gz` | `deleted db-2-20261107.tar.gz` |  |
| open | 1 | `stdout:text:remov→delet` | tmp/port-rotate/cases/mixed-case | `removed Zed-20261105.tar.gz` | `deleted Zed-20261105.tar.gz` |  |
| open | 1 | `exit:1→64` | tmp/port-rotate/cases/no-args | `1` | `64` |  |
| open | 1 | `stdout:text:removed db-9→deleted db-9` | tmp/port-rotate/cases/prefix-hosts | `removed db-20261105.tar.gz` | `deleted db-20261107.tar.gz` |  |
