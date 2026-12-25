# Divergence Ledger

match 3/23 (13.0%), 0 exempt, 10 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 6 | `stdout:text:remov→delet` | tmp/rotate-port/cases/attached-k.json | `removed alpha-20261107.tar.gz` | `deleted alpha-20261107.tar.gz` |  |
| open | 3 | `stdout:line-moved` | tmp/rotate-port/cases/caller-nightly-legal.json | `--- left:` | `deleted alpha-20261109.tar.gz` |  |
| open | 3 | `exit:0→1` | tmp/rotate-port/cases/dir-is-file.json | `0` | `1` |  |
| open | 2 | `stdout:text:removed db-primary-9→deleted db-primary-9` | tmp/rotate-port/cases/caller-crontab.json | `removed db-primary-20261105.tar.gz` | `deleted db-primary-20261107.tar.gz` |  |
| open | 1 | `stdout:text:removed alpha-9→deleted alpha-9` | tmp/rotate-port/cases/caller-nightly-edge.json | `removed alpha-20261102.tar.gz` | `deleted alpha-20261109.tar.gz` |  |
| open | 1 | `stdout:text:removed a-9→deleted .partial-9` | tmp/rotate-port/cases/dotfiles.json | `removed a-20261101.tar.gz` | `deleted .partial-20261102.tar.gz` |  |
| open | 1 | `stdout:text:removed a-9→deleted a-9` | tmp/rotate-port/cases/keep-leading-zero.json | `removed a-20261104.tar.gz` | `deleted a-20261102.tar.gz` |  |
| open | 1 | `exit:1→64` | tmp/rotate-port/cases/no-dir.json | `1` | `64` |  |
| open | 1 | `exit:1→0` | tmp/rotate-port/cases/space-in-host.json | `1` | `0` |  |
| open | 1 | `exit:64→1` | tmp/rotate-port/cases/unknown-flag.json | `64` | `1` |  |
