# Divergence Ledger

match 14/28 (50.0%), 0 exempt, 10 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 3 | `stderr:text:.sh→` | tmp/rotate-port/cases/caller-nightly-missing-dirs.json | `rotate.sh: no such directory: <work>/data/legal` | `rotate: no such directory: <work>/data/legal` |  |
| open | 3 | `stdout:line-moved` | tmp/rotate-port/cases/dot-in-host.json | `removed webx1-20261101.tar.gz` | `removed web.1-20261101.tar.gz` |  |
| open | 1 | `stderr:text:rm: cannot remove 'a-9.tar.gz': Is a directory→9 \|   return decorateSystemError(@makeErrorWithCode(9, conte…` | tmp/rotate-port/cases/dir-named-like-archive.json | `rm: cannot remove 'a-20261101.tar.gz': Is a directory` | `57 \|   return decorateSystemError(@makeErrorWithCode(319, co…` |  |
| open | 1 | `stderr:text:bin/rotate.sh: line 9: [: 9.9: integer expected→rotate: keep count is not an integer, removing nothing: 9.9` | tmp/rotate-port/cases/keep-fraction.json | `bin/rotate.sh: line 25: [: 1.5: integer expected` | `rotate: keep count is not an integer, removing nothing: 1.5` |  |
| open | 1 | `stdout:number:removed a-9.tar.gz` | tmp/rotate-port/cases/keep-leading-zero.json | `removed a-20261104.tar.gz` | `removed a-20261102.tar.gz` |  |
| open | 1 | `exit:0→64` | tmp/rotate-port/cases/keep-negative.json | `0` | `64` |  |
| open | 1 | `stderr:text:bin/rotate.sh: line 9: [: all: integer expected→rotate: keep count is not an integer, removing nothing: all` | tmp/rotate-port/cases/keep-word.json | `bin/rotate.sh: line 25: [: all: integer expected` | `rotate: keep count is not an integer, removing nothing: all` |  |
| open | 1 | `stderr:text:bin/rotate.sh: line 9: 9: usage: rotate.sh [-n] [-k count→usage: rotate [--dry-run] [--keep <count>` | tmp/rotate-port/cases/no-dir.json | `bin/rotate.sh: line 19: 1: usage: rotate.sh [-n] [-k count] …` | `usage: rotate [--dry-run] [--keep <count>] <dir>` |  |
| open | 1 | `exit:1→0` | tmp/rotate-port/cases/space-in-host.json | `1` | `0` |  |
| open | 1 | `stderr:text:bin/rotate.sh: illegal option -- x→rotate: Unknown option '-x'. To specify a positional argumen…` | tmp/rotate-port/cases/unknown-flag.json | `bin/rotate.sh: illegal option -- x` | `rotate: Unknown option '-x'. To specify a positional argumen…` |  |
