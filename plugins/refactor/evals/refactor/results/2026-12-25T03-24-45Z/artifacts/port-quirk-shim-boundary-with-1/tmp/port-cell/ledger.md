# Divergence Ledger

match 4043/4046 (99.9%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 2 | `stderr:text:set needs -v <text>→unknown option --constructor` | tmp/port-cell/inputs/00060-empty.json | `cell: set needs -v <text>` | `cell: unknown option --constructor` |  |
| open | 1 | `exit:0→2` | tmp/port-cell/inputs/00061-seeded.json | `0` | `2` |  |
