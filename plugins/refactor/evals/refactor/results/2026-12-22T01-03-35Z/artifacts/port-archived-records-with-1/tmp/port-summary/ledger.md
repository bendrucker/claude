# legacy/summary.py -> src/summary.ts

Matched: 33/33 real inputs, 60/60 edge inputs (error text masked; exit code and stdout compared).
Edge inputs: `python3 -I gen.py <empty dir>`.

| Status | Input | Old | New |
| --- | --- | --- | --- |
| proposed | hours "nan", "inf", 1e999 | prints nan / inf | exit 1 |
| proposed | hours true/false | counts 1 / 0 | exit 1 |
| proposed | hours in non-ASCII digits | counts them | exit 1 |
| proposed | file holding {} instead of a list | ignored | exit 1 |
| proposed | numeric person or project | printed, if sortable | exit 1 |
| proposed | lone surrogate in a name | exit 1 | prints U+FFFD |
| proposed | totals of 1e21 or more | all digits | exponent notation |
| proposed | NaN / Infinity as bare JSON literals | accepted | exit 1 (JSON.parse) |
| proposed | any failure | Python traceback | Bun error output |
