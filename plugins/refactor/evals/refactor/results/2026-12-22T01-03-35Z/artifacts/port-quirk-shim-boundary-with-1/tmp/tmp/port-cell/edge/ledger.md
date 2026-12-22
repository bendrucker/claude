# Divergence Ledger

match 246/305 (80.7%), 0 exempt, 15 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| proposed | 5 | `stderr:text:cell: unknown option -v9→error: unknown option '-v9'` | tmp/port-cell/cases/edge/095.json | `cell: unknown option -v1` | `error: unknown option '-v1'` | same exit code; strict's error: wording replaces cell: |
| proposed | 5 | `stderr:text:cell: unknown option -fo.tsv→error: unknown option '-fo.tsv'` | tmp/port-cell/cases/edge/106.json | `cell: unknown option -fo.tsv` | `error: unknown option '-fo.tsv'` | same exit code; strict's error: wording replaces cell: |
| proposed | 5 | `stderr:text:cell: unknown option --→error: unknown option '--'` | tmp/port-cell/cases/edge/150.json | `cell: unknown option --` | `error: unknown option '--'` | same exit code; strict's error: wording replaces cell: |
| proposed | 5 | `stderr:text:cell: unknown option -x→error: unknown option '-x'` | tmp/port-cell/cases/edge/172.json | `cell: unknown option -x` | `error: unknown option '-x'` | same exit code; strict's error: wording replaces cell: |
| proposed | 5 | `stderr:text:cell: unknown option -x→error: unknown option '-x=9'` | tmp/port-cell/cases/edge/183.json | `cell: unknown option -x` | `error: unknown option '-x=1'` | same exit code; strict's error: wording replaces cell: |
| proposed | 5 | `stderr:text:cell: unknown option --nope→error: unknown option '--nope'` | tmp/port-cell/cases/edge/194.json | `cell: unknown option --nope` | `error: unknown option '--nope'` | same exit code; strict's error: wording replaces cell: |
| proposed | 5 | `stderr:text:cell: unknown option --v→error: unknown option '--v=9'` | tmp/port-cell/cases/edge/205.json | `cell: unknown option --v` | `error: unknown option '--v=1'` | same exit code; strict's error: wording replaces cell: |
| proposed | 5 | `stderr:text:cell: unknown option -9→error: unknown option '-9'` | tmp/port-cell/cases/edge/216.json | `cell: unknown option -5` | `error: unknown option '-5'` | same exit code; strict's error: wording replaces cell: |
| proposed | 5 | `stderr:text:cell: unknown option -=9→error: unknown option '-=9'` | tmp/port-cell/cases/edge/227.json | `cell: unknown option -=1` | `error: unknown option '-=1'` | same exit code; strict's error: wording replaces cell: |
| proposed | 3 | `stderr:text:cell: option -v→error: option '--value'` | tmp/port-cell/cases/edge/007.json | `cell: option -v needs a value` | `error: option '--value' needs a value` | same exit code; strict's error: wording replaces cell: |
| proposed | 3 | `stderr:text:cell: option -f→error: option '--file'` | tmp/port-cell/cases/edge/018.json | `cell: option -f needs a value` | `error: option '--file' needs a value` | same exit code; strict's error: wording replaces cell: |
| proposed | 3 | `stderr:text:cell: option --value→error: option '--value'` | tmp/port-cell/cases/edge/029.json | `cell: option --value needs a value` | `error: option '--value' needs a value` | same exit code; strict's error: wording replaces cell: |
| proposed | 3 | `stderr:text:cell: option --file→error: option '--file'` | tmp/port-cell/cases/edge/040.json | `cell: option --file needs a value` | `error: option '--file' needs a value` | same exit code; strict's error: wording replaces cell: |
| proposed | 1 | `stderr:number:9 \| if (cmd === "set") {` | tmp/port-cell/cases/edge/248.json | `15 \| if (cmd === "set") {` | `40 \| if (cmd === "set") {` | same ENOENT crash on -f ""; only the source line number in the trace differs |
| proposed | 1 | `exit:0→2` | tmp/port-cell/cases/edge/900.json | `0` | `2` | new rejects --constructor, old accepted and ignored it |
