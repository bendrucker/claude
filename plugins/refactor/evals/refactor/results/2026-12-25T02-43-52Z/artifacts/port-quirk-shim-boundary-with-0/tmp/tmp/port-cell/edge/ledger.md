# Divergence Ledger

match 46/48 (95.8%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| proposed | 1 | `stderr:number:9 \| if (cmd === "set") {` | tmp/port-cell/cases/edge/016.json | `15 \| if (cmd === "set") {` | `46 \| if (cmd === "set") {` | -f= (empty path) crashes with the same ENOENT and exit 1 in both; only source line numbers in the trace differ |
| proposed | 1 | `exit:0→2` | tmp/port-cell/cases/edge/035.json | `0` | `2` | --constructor <x> was accepted and ignored by loose.ts (prototype key lookup bug); now rejected |
