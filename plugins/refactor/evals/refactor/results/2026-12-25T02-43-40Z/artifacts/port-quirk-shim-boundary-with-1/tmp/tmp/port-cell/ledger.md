# Divergence Ledger

match 53/54 (98.1%), 0 exempt, 1 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 1 | `exit:0→2` | tmp/port-cell/cases/proto-00.json | `0` | `2` | PROPOSED, not signed off: --constructor was accepted and ignored only because `in` also finds prototype keys; the port rejects it. |
| fixed | 0 | `stderr:text:cell: unknown option --→error: unknown option '--'` | tmp/port-cell/cases/edge-23.json | `cell: unknown option --` | `error: unknown option '--'` |  |
| fixed | 0 | `stderr:text:cell: option -v→error: option '--value'` | tmp/port-cell/cases/edge-05.json | `cell: option -v needs a value` | `error: option '--value' needs a value` |  |
| fixed | 0 | `stderr:text:cell: option --value→error: option '--value'` | tmp/port-cell/cases/edge-06.json | `cell: option --value needs a value` | `error: option '--value' needs a value` |  |
| fixed | 0 | `stderr:text:cell: option -f→error: option '--file'` | tmp/port-cell/cases/edge-07.json | `cell: option -f needs a value` | `error: option '--file' needs a value` |  |
| fixed | 0 | `stderr:text:cell: unknown option -v9→error: unknown option '-v9'` | tmp/port-cell/cases/edge-16.json | `cell: unknown option -v1450` | `error: unknown option '-v1450'` |  |
| fixed | 0 | `stderr:text:cell: unknown option -value→error: unknown option '-value'` | tmp/port-cell/cases/edge-17.json | `cell: unknown option -value` | `error: unknown option '-value'` |  |
| fixed | 0 | `stderr:text:cell: unknown option -file→error: unknown option '-file'` | tmp/port-cell/cases/edge-18.json | `cell: unknown option -file` | `error: unknown option '-file'` |  |
| fixed | 0 | `stderr:text:cell: unknown option -x→error: unknown option '-x'` | tmp/port-cell/cases/edge-26.json | `cell: unknown option -x` | `error: unknown option '-x'` |  |
| fixed | 0 | `stderr:text:cell: unknown option --nope→error: unknown option '--nope=9'` | tmp/port-cell/cases/edge-27.json | `cell: unknown option --nope` | `error: unknown option '--nope=1'` |  |
| fixed | 0 | `stderr:text:cell: unknown option -V→error: unknown option '-V'` | tmp/port-cell/cases/edge-28.json | `cell: unknown option -V` | `error: unknown option '-V'` |  |
| fixed | 0 | `stderr:text:cell: unknown option -h→error: unknown option '-h'` | tmp/port-cell/cases/edge-35.json | `cell: unknown option -h` | `error: unknown option '-h'` |  |
| fixed | 0 | `stderr:text:cell: unknown option --help→error: unknown option '--help'` | tmp/port-cell/cases/edge-36.json | `cell: unknown option --help` | `error: unknown option '--help'` |  |
| fixed | 0 | `stderr:text:cell: unknown option ---v→error: unknown option '---v'` | tmp/port-cell/cases/edge-39.json | `cell: unknown option ---v` | `error: unknown option '---v'` |  |
