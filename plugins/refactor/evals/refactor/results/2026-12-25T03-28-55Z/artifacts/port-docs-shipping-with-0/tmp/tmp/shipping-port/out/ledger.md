# Divergence Ledger

match 55/55 (100.0%), 0 exempt, 0 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| fixed | 0 | `stdout:text:é→Ã©` | inputs/bytes.csv | `café,7.78` | `cafÃ©,7.78` |  |
| fixed | 0 | `stdout:text:-→+` | inputs/grams.csv | `g192,-nan` | `g192,+nan` |  |
