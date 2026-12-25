# Divergence Ledger

match 40/237 (16.9%), 0 exempt, 17 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 48 | `stdout:line-moved` | tmp/port-rotate/cases/031.json | `--- left ---` | `deleted web-20261109.tar.gz` |  |
| open | 34 | `stdout:text:remov→delet` | tmp/port-rotate/cases/029.json | `removed web-20261102.tar.gz` | `deleted web-20261102.tar.gz` |  |
| open | 26 | `stdout:text:removed alpha-9→deleted web-9` | tmp/port-rotate/cases/033.json | `removed alpha-20261105.tar.gz` | `deleted web-20261108.tar.gz` |  |
| open | 20 | `exit:0→1` | tmp/port-rotate/cases/017.json | `0` | `1` |  |
| open | 20 | `exit:1→0` | tmp/port-rotate/cases/169.json | `1` | `0` |  |
| open | 7 | `stdout:text:removed web-9→deleted web-9` | tmp/port-rotate/cases/043.json | `removed web-20261102.tar.gz` | `deleted web-20261109.tar.gz` |  |
| open | 6 | `stderr:text:/srv/claude-eval/claude-eval-eShnAP/home/cwd/bin/rotate.sh: …→` | tmp/port-rotate/cases/019.json | `/srv/claude-eval/claude-eval-eShnAP/home/cwd/bin/rotate.sh: …` | `` |  |
| open | 6 | `stdout:text:removed db-9→deleted db-9` | tmp/port-rotate/cases/093.json | `removed db-20261102.tar.gz` | `deleted db-20261105.tar.gz` |  |
| open | 6 | `stdout:text:removed ax→deleted a.` | tmp/port-rotate/cases/201.json | `removed axb-20261102.tar.gz` | `deleted a.b-20261102.tar.gz` |  |
| open | 6 | `stdout:text:removed a.b-9.tar.gz→--- left ---` | tmp/port-rotate/cases/203.json | `removed a.b-20261103.tar.gz` | `--- left ---` |  |
| open | 4 | `stdout:text:removed web-9.tar.gz→--- left ---` | tmp/port-rotate/cases/055.json | `removed web-20261101.tar.gz` | `--- left ---` |  |
| open | 4 | `stdout:text:removed db-9→deleted db-replica-9` | tmp/port-rotate/cases/089.json | `removed db-20261105.tar.gz` | `deleted db-replica-20261106.tar.gz` |  |
| open | 2 | `stdout:text:removed db-9→deleted db-primary-9` | tmp/port-rotate/cases/095.json | `removed db-20261101.tar.gz` | `deleted db-primary-20261105.tar.gz` |  |
| open | 2 | `stdout:text:removed db.example.com-9→deleted db.example.com-9` | tmp/port-rotate/cases/127.json | `removed db.example.com-20261102.tar.gz` | `deleted db.example.com-20261109.tar.gz` |  |
| open | 2 | `stdout:text:removed db.example.com-9.tar.gz→--- left ---` | tmp/port-rotate/cases/139.json | `removed db.example.com-20261101.tar.gz` | `--- left ---` |  |
| open | 2 | `exit:1→64` | tmp/port-rotate/cases/229.json | `1` | `64` |  |
| open | 2 | `exit:64→1` | tmp/port-rotate/cases/231.json | `64` | `1` |  |
