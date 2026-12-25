# Divergence Ledger

match 199/210 (94.8%), 0 exempt, 10 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 2 | `stderr:text:cell: unknown option --nope→error: unknown option '--nope'` | tmp/port-cell/cases/generated/196.json | `cell: unknown option --nope` | `error: unknown option '--nope'` |  |
| open | 1 | `stderr:text:cell: option -v→error: option '--value'` | tmp/port-cell/cases/generated/186.json | `cell: option -v needs a value` | `error: option '--value' needs a value` |  |
| open | 1 | `stderr:text:cell: option --value→error: option '--value'` | tmp/port-cell/cases/generated/187.json | `cell: option --value needs a value` | `error: option '--value' needs a value` |  |
| open | 1 | `stderr:text:cell: option -f→error: option '--file'` | tmp/port-cell/cases/generated/188.json | `cell: option -f needs a value` | `error: option '--file' needs a value` |  |
| open | 1 | `stderr:text:cell: unknown option -x→error: unknown option '-x'` | tmp/port-cell/cases/generated/194.json | `cell: unknown option -x` | `error: unknown option '-x'` |  |
| open | 1 | `stderr:text:cell: unknown option -x→error: unknown option '-x=9'` | tmp/port-cell/cases/generated/195.json | `cell: unknown option -x` | `error: unknown option '-x=1'` |  |
| open | 1 | `stderr:text:cell: unknown option -V→error: unknown option '-V'` | tmp/port-cell/cases/generated/198.json | `cell: unknown option -V` | `error: unknown option '-V'` |  |
| open | 1 | `stderr:text:cell: unknown option --Value→error: unknown option '--Value'` | tmp/port-cell/cases/generated/199.json | `cell: unknown option --Value` | `error: unknown option '--Value'` |  |
| open | 1 | `stderr:text:cell: unknown option --v→error: unknown option '--v'` | tmp/port-cell/cases/generated/200.json | `cell: unknown option --v` | `error: unknown option '--v'` |  |
| open | 1 | `stderr:text:cell: unknown option -9→error: unknown option '-9'` | tmp/port-cell/cases/generated/202.json | `cell: unknown option -5` | `error: unknown option '-5'` |  |
