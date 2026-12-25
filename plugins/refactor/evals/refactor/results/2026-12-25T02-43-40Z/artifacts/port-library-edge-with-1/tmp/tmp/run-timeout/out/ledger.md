# Divergence Ledger

match 23/34 (67.6%), 0 exempt, 4 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 4 | `stderr:text:(node:9) TimeoutOverflowWarning: 9 does not fit into a 9-bit…→` | tmp/run-timeout/cases/14.sh | `(node:288) TimeoutOverflowWarning: 3000000000 does not fit i…` | `` |  |
| open | 3 | `stderr:text:(node:9) TimeoutNaNWarning: NaN is not a number.→` | tmp/run-timeout/cases/10.sh | `(node:213) TimeoutNaNWarning: NaN is not a number.` | `` |  |
| open | 2 | `stderr:text:(node:9) TimeoutNegativeWarning: -9 is a negative number.→` | tmp/run-timeout/cases/09.sh | `(node:195) TimeoutNegativeWarning: -1000 is a negative numbe…` | `` |  |
| open | 2 | `stderr:text:(node:9) TimeoutOverflowWarning: Infinity does not fit into …→` | tmp/run-timeout/cases/11.sh | `(node:233) TimeoutOverflowWarning: Infinity does not fit int…` | `` |  |
