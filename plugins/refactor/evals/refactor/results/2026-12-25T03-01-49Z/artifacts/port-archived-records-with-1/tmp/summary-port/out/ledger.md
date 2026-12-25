# Divergence Ledger

match 400/437 (91.5%), 0 exempt, 6 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 13 | `stderr:text:Traceback (most recent call last):→9 \| ` | tmp/summary-port/cases/hours-04 | `Traceback (most recent call last):` | `36 \| ` |  |
| open | 8 | `exit:0→1` | tmp/summary-port/cases/hours-arabic-digit | `0` | `1` |  |
| open | 7 | `stderr:text:Traceback (most recent call last):→9 \|       names = readdirSync(dir);` | tmp/summary-port/cases/arg-empty | `Traceback (most recent call last):` | `18 \|       names = readdirSync(dir);` |  |
| open | 5 | `stderr:text:Traceback (most recent call last):→9 \|       continue; // a missing or unreadable directory con…` | tmp/summary-port/cases/shape-dict | `Traceback (most recent call last):` | `20 \|       continue; // a missing or unreadable directory co…` |  |
| open | 3 | `stderr:text:Traceback (most recent call last):→9 \|   const totals = new Map<string, Map<string, number>>();` | tmp/summary-port/cases/missing-person | `Traceback (most recent call last):` | `61 \|   const totals = new Map<string, Map<string, number>>()…` |  |
| open | 1 | `stderr:text:Traceback (most recent call last):→9 \| }` | tmp/summary-port/cases/shape-listofnull | `Traceback (most recent call last):` | `58 \| }` |  |
