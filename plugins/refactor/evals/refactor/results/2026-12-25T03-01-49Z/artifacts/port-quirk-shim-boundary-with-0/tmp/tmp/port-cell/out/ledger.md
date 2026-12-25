# Divergence Ledger

match 5298/5622 (94.2%), 0 exempt, 18 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 84 | `stderr:text:usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […→cell: unknown option --constructor` | tmp/port-cell/cases/01107.json | `usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […` | `cell: unknown option --constructor` |  |
| open | 69 | `exit:0→2` | tmp/port-cell/cases/03222.json | `0` | `2` |  |
| open | 66 | `stderr:text:option --constructor needs a value→unknown option --constructor` | tmp/port-cell/cases/00184.json | `cell: option --constructor needs a value` | `cell: unknown option --constructor` |  |
| open | 48 | `stderr:text:set needs -v <text>→unknown option --constructor` | tmp/port-cell/cases/01697.json | `cell: set needs -v <text>` | `cell: unknown option --constructor` |  |
| open | 8 | `stderr:number:9 \| if (cmd === "set") {` | tmp/port-cell/cases/00113.json | `15 \| if (cmd === "set") {` | `48 \| if (cmd === "set") {` |  |
| open | 8 | `stderr:text:x→-constructor` | tmp/port-cell/cases/02635.json | `cell: unknown option -x` | `cell: unknown option --constructor` |  |
| open | 5 | `stderr:text:option -v needs a value→unknown option --constructor` | tmp/port-cell/cases/02627.json | `cell: option -v needs a value` | `cell: unknown option --constructor` |  |
| open | 5 | `stderr:text:v9→-constructor` | tmp/port-cell/cases/02631.json | `cell: unknown option -v3` | `cell: unknown option --constructor` |  |
| open | 5 | `stderr:text:bogus→constructor` | tmp/port-cell/cases/02637.json | `cell: unknown option --bogus` | `cell: unknown option --constructor` |  |
| open | 4 | `stderr:text:option -f needs a value→unknown option --constructor` | tmp/port-cell/cases/02633.json | `cell: option -f needs a value` | `cell: unknown option --constructor` |  |
| open | 4 | `stderr:text:-value→constructor` | tmp/port-cell/cases/02643.json | `cell: unknown option ---value` | `cell: unknown option --constructor` |  |
| open | 3 | `stderr:text:→constructor` | tmp/port-cell/cases/02625.json | `cell: unknown option --` | `cell: unknown option --constructor` |  |
| open | 3 | `stderr:text:v→constructor` | tmp/port-cell/cases/02640.json | `cell: unknown option --v` | `cell: unknown option --constructor` |  |
| open | 3 | `stderr:text:V→-constructor` | tmp/port-cell/cases/02642.json | `cell: unknown option -V` | `cell: unknown option --constructor` |  |
| open | 3 | `exit:1→2` | tmp/port-cell/cases/04641.json | `1` | `2` |  |
| open | 2 | `stderr:text:option --value needs a value→unknown option --constructor` | tmp/port-cell/cases/02628.json | `cell: option --value needs a value` | `cell: unknown option --constructor` |  |
| open | 2 | `stderr:text:vf→-constructor` | tmp/port-cell/cases/02632.json | `cell: unknown option -vf` | `cell: unknown option --constructor` |  |
| open | 2 | `stderr:text:Value=9→constructor` | tmp/port-cell/cases/02639.json | `cell: unknown option --Value=1` | `cell: unknown option --constructor` |  |
