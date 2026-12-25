# Divergence Ledger

match 238/502 (47.4%), 0 exempt, 30 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 28 | `stdout:text:→=` | tmp/port-cell/cases/0000.json | `B1 := "1450"` | `B1 := "=1450"` |  |
| open | 23 | `exit:0→2` | tmp/port-cell/cases/0162.json | `0` | `2` |  |
| open | 20 | `exit:2→0` | tmp/port-cell/cases/0044.json | `2` | `0` |  |
| open | 16 | `stderr:text:usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […→error: too many arguments (expected 9)` | tmp/port-cell/cases/0176.json | `usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […` | `error: too many arguments (expected 1)` |  |
| open | 16 | `stderr:text:cell: unknown option -x→error: unknown option '-x'` | tmp/port-cell/cases/0224.json | `cell: unknown option -x` | `error: unknown option '-x'` |  |
| open | 16 | `stderr:text:cell: unknown option --bogus→error: unknown option '--bogus'` | tmp/port-cell/cases/0232.json | `cell: unknown option --bogus` | `error: unknown option '--bogus'` |  |
| open | 15 | `exit:1→2` | tmp/port-cell/cases/0165.json | `1` | `2` |  |
| open | 8 | `stderr:text:cell: set needs -v <text>→error: too many arguments (expected 9)` | tmp/port-cell/cases/0160.json | `cell: set needs -v <text>` | `error: too many arguments (expected 1)` |  |
| open | 8 | `stderr:text:cell: unknown option --→error: too many arguments (expected 9)` | tmp/port-cell/cases/0210.json | `cell: unknown option --` | `error: too many arguments (expected 1)` |  |
| open | 8 | `stderr:text:cell: unknown option --bogus→error: unknown option '--bogus=9'` | tmp/port-cell/cases/0240.json | `cell: unknown option --bogus` | `error: unknown option '--bogus=1'` |  |
| open | 8 | `stderr:text:cell: unknown option -x→error: unknown option '-x=9'` | tmp/port-cell/cases/0248.json | `cell: unknown option -x` | `error: unknown option '-x=1'` |  |
| open | 8 | `stderr:text:cell: unknown option -value→error: too many arguments (expected 9)` | tmp/port-cell/cases/0286.json | `cell: unknown option -value` | `error: too many arguments (expected 1)` |  |
| open | 8 | `stderr:text:cell: unknown option --v→error: unknown option '--v'` | tmp/port-cell/cases/0302.json | `cell: unknown option --v` | `error: unknown option '--v'` |  |
| open | 8 | `stderr:text:cell: unknown option -V→error: unknown option '-V'` | tmp/port-cell/cases/0310.json | `cell: unknown option -V` | `error: unknown option '-V'` |  |
| open | 8 | `stderr:text:cell: unknown option --Value=9→error: unknown option '--Value=9'` | tmp/port-cell/cases/0318.json | `cell: unknown option --Value=1` | `error: unknown option '--Value=1'` |  |
| open | 8 | `stderr:text:cell: unknown option -9→error: unknown option '-9'` | tmp/port-cell/cases/0326.json | `cell: unknown option -5` | `error: unknown option '-5'` |  |
| open | 8 | `stderr:text:cell: unknown option --toString=9→error: unknown option '--toString=9'` | tmp/port-cell/cases/0358.json | `cell: unknown option --toString=1` | `error: unknown option '--toString=1'` |  |
| open | 8 | `stderr:text:cell: unknown option --__proto__=9→error: unknown option '--__proto__=9'` | tmp/port-cell/cases/0366.json | `cell: unknown option --__proto__=1` | `error: unknown option '--__proto__=1'` |  |
| open | 6 | `exit:2→1` | tmp/port-cell/cases/0213.json | `2` | `1` |  |
| open | 4 | `stderr:text:cell: option -v→error: option '--value'` | tmp/port-cell/cases/0054.json | `cell: option -v needs a value` | `error: option '--value' needs a value` |  |
| open | 4 | `stderr:text:unknown option --→set needs -v <text>` | tmp/port-cell/cases/0208.json | `cell: unknown option --` | `cell: set needs -v <text>` |  |
| open | 4 | `stderr:text:cell: option --value→error: option '--value'` | tmp/port-cell/cases/0262.json | `cell: option --value needs a value` | `error: option '--value' needs a value` |  |
| open | 4 | `stderr:text:cell: option -f→error: option '--file'` | tmp/port-cell/cases/0270.json | `cell: option -f needs a value` | `error: option '--file' needs a value` |  |
| open | 4 | `stderr:text:cell: option --file→error: option '--file'` | tmp/port-cell/cases/0278.json | `cell: option --file needs a value` | `error: option '--file' needs a value` |  |
| open | 4 | `stderr:text:cell: set needs -v <text>→error: unknown option '--constructor'` | tmp/port-cell/cases/0334.json | `cell: set needs -v <text>` | `error: unknown option '--constructor'` |  |
| open | 4 | `stderr:text:cell: option --constructor needs a value→error: unknown option '--constructor'` | tmp/port-cell/cases/0350.json | `cell: option --constructor needs a value` | `error: unknown option '--constructor'` |  |
| open | 2 | `stderr:text:unknown option -fs.tsv→set needs -v <text>` | tmp/port-cell/cases/0294.json | `cell: unknown option -fs.tsv` | `cell: set needs -v <text>` |  |
| open | 2 | `stderr:text:cell: set needs -v <text>→error: unknown option '--constructor=z'` | tmp/port-cell/cases/0342.json | `cell: set needs -v <text>` | `error: unknown option '--constructor=z'` |  |
| open | 2 | `exit:1→0` | tmp/port-cell/cases/0424.json | `1` | `0` |  |
| open | 2 | `stderr:text:old→naive` | tmp/port-cell/cases/0432.json | `      at /srv/claude-eval/claude-eval-TfVmkA/home/cwd/tmp/po…` | `      at /srv/claude-eval/claude-eval-TfVmkA/home/cwd/tmp/po…` |  |
