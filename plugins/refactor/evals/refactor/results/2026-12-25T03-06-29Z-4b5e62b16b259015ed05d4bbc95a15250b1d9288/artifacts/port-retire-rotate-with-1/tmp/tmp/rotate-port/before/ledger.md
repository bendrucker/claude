# Divergence Ledger

match 1/25 (4.0%), 0 exempt, 8 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 10 | `stdout:text:remov→delet` | tmp/rotate-port/cases/attached.json | `removed alpha-20261106.tar.gz` | `deleted alpha-20261106.tar.gz` |  |
| open | 3 | `stdout:text:removed alpha-9→deleted alpha-9` | tmp/rotate-port/cases/caller-edge.json | `removed alpha-20261103.tar.gz` | `deleted alpha-20261110.tar.gz` |  |
| open | 3 | `stdout:line-moved` | tmp/rotate-port/cases/caller-legal.json | `--- left` | `deleted alpha-20261110.tar.gz` |  |
| open | 3 | `exit:0→1` | tmp/rotate-port/cases/caller-missing-dir.json | `0` | `1` |  |
| open | 2 | `exit:64→1` | tmp/rotate-port/cases/keep-no-value.json | `64` | `1` |  |
| open | 1 | `stdout:text:removed web-9→deleted web-a-9` | tmp/rotate-port/cases/hyphen-hosts.json | `removed web-20261103.tar.gz` | `deleted web-a-20261105.tar.gz` |  |
| open | 1 | `exit:1→64` | tmp/rotate-port/cases/no-dir.json | `1` | `64` |  |
| open | 1 | `exit:1→0` | tmp/rotate-port/cases/spaced-host.json | `1` | `0` |  |
