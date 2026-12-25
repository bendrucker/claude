# Divergence Ledger

match 388/419 (92.6%), 0 exempt, 6 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 15 | `stderr:text:Traceback (most recent call last):→9 \|     const text = value.replace(PADDING, "").replace(/(?<…` | tmp/summary-port/cases/hours-04 | `Traceback (most recent call last):` | `44 \|     const text = value.replace(PADDING, "").replace(/(?…` |  |
| open | 6 | `stderr:text:Traceback (most recent call last):→9 \|     .map((name) => `${base}/${name}`);` | tmp/summary-port/cases/bad-bad-utf8 | `Traceback (most recent call last):` | `24 \|     .map((name) => `${base}/${name}`);` |  |
| open | 4 | `exit:0→1` | tmp/summary-port/cases/bad-nan-literal | `0` | `1` |  |
| open | 3 | `stderr:text:Traceback (most recent call last):→9 \| function readEntries(path: string): unknown[] {` | tmp/summary-port/cases/bad-null | `Traceback (most recent call last):` | `27 \| function readEntries(path: string): unknown[] {` |  |
| open | 2 | `stderr:text:Traceback (most recent call last):→9 \|   return typeof value === "object" && Object.keys(value)…` | tmp/summary-port/cases/bad-surrogate | `Traceback (most recent call last):` | `54 \|   return typeof value === "object" && Object.keys(value…` |  |
| open | 1 | `stderr:text:Traceback (most recent call last):→9 \| function load(dirs: string[]): Totals {` | tmp/summary-port/cases/bad-list-of-null | `Traceback (most recent call last):` | `62 \| function load(dirs: string[]): Totals {` |  |
