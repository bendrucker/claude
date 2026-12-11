---
fail: []
---
<rewrite>
Fixes two silent data-loss bugs in explicit `read_csv` columns, on both readers.

#### `TIME` drops AM/PM

`columns := {'start': 'TIME'}` read `07:15:00 PM` as `07:15:00`. The lenient cast stops at the first unrecognized character, so the `%p` fallback never ran. `TIME` now parses strictly.

| Value | Before | After |
| --- | --- | --- |
| `07:15:00 PM` | `07:15:00` | `19:15:00` |
| `19:15:00 PM` | `19:15:00` | error |
| `19:15:00+02:00` | `19:15:00` | error, points to `TIMETZ` |
| `19:15:00Z`, `UTC` | `19:15:00` | unchanged |

Errors read NULL under `ignore_errors`. `TIMETZ` now accepts `Z` and `UTC`.

#### Quoted typed lists

`INTEGER[]` over `"4;5"` read `[45]` buffered and `[NULL]` streaming. Each delimited part is now an item. `VARCHAR[]` still keeps the cell as one string.
</rewrite>

Cut the Tests section (Added `test/sql/explicit_time_ampm.test`, marker spellings) and the docs/parameters.rst line.
