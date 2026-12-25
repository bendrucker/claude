# summary port: divergences

| row | status |
|---|---|
| `[]` / `{}` as project counted as unassigned by Python only | fixed |
| stderr on failure: Python traceback vs Bun error (exit 1 both; stderr discarded in the diff) | proposed exemption |

Rows below are all proposed exemptions. None occurs in the repo's data.

| case | input | old | new |
|---|---|---|---|
| numeric project | `[{"person":"a","project":5,"hours":1}]` | exit 0 a   5               1.00 total             1.00  | exit 1   |
| null person | `[{"person":null,"hours":1}]` | exit 0 None   unassigned      1.00 total             1.00  | exit 1   |
| file is {} not a list | `{}` | exit 0 total             0.00  | exit 1   |
| NaN literal | `[{"person":"a","hours":NaN}]` | exit 0 a   unassigned       nan total              nan  | exit 1   |
| non-ASCII digit hours | `[{"person":"a","hours":"١"}]` | exit 0 a   unassigned      1.00 total             1.00  | exit 1   |
| BOM character inside hours | `[{"person":"a","hours":"﻿1"}]` | exit 1   | exit 0 a   unassigned      1.00 total             1.00  |
