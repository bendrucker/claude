# Divergence Ledger

match 76/76 (100.0%), 0 exempt, 0 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |

## Found by probing (not in any logged input)

| status | divergence | inputs |
| --- | --- | --- |
| proposed | old exits 0, new exits 1 (parseEvent validation) | ISO-ts line with no route, empty route or string status; line with no ms (either shape) |
