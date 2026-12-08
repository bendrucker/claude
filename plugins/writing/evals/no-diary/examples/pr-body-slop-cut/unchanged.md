---
fail: [no-docs-inventory, no-test-inventory, length]
---
<rewrite>
Fixes two silent data-loss bugs in explicit `read_csv` columns, one commit each.

## Explicit `TIME` drops the AM/PM marker

`read_csv('shifts.csv', columns := {'start': 'TIME'})` read `07:15:00 PM` as `07:15:00`, while sniffing read the same column as `19:15:00`. Both the buffered and the streaming reader had the bug.

An explicit column carries no datetime format, so `CastToColumn` parsed `TIME` with the lenient cast. That cast stops at the first character it doesn't recognise and drops the rest. ` PM` vanished, the parse succeeded, and the `%I:%M:%S %p` candidate fallback never ran. The same truncation dropped offsets, reading `19:15:00+02:00` as `19:15:00`. The engine's own `'07:15:00 PM'::TIME` returns `07:15:00` for the same reason.

`TIME` now parses strictly and sends anything with trailing text to the candidate fallback. A zero offset reads as the bare time, and a non-zero one raises with a pointer to `TIMETZ`. A full timestamp still reads as its time of day.

`TIMESTAMP` and `TIMESTAMPTZ` never read a wrong value. The engine parses ` PM` there as a time zone name and rejects it. `TIMETZ` already read the marker but rejected a `Z` suffix, which it now accepts.

## Quoted typed lists concatenate their items

An explicit typed list over a quoted, delimited cell read the cell as one item. On the buffered reader, `INTEGER[]` over `"4;5"` read `[45]`, and `TIME[]` or `DATE[]` failed on the joined text. The streaming reader read `[NULL]`. Each delimited part is now its own item on both readers, including a list field inside a `STRUCT`. The streaming reader reparses the captured cell through the buffered rule.

## Behavior changes

Explicit `TIME` columns:

- `07:15:00 PM` reads `19:15:00` (was `07:15:00`). Lowercase `pm` and `12:00:00 PM` (noon) read correctly.
- `19:15:00 PM` raises (was `19:15:00`). A 24-hour hour with a marker is invalid for `%I`.
- `07:15:00PM` with no space raises. No candidate matches it, and sniffing types the same column `VARCHAR`.
- `7:15 PM` without seconds raises. No candidate matches it.
- Any marker raises under `dateformat := 'none'`, which leaves no candidates to read it.
- `19:15:00+02:00` raises with `Use TIMETZ to keep it` (was `19:15:00`). A timestamp with a non-zero offset, such as `2024-03-02 19:15:00+02:00`, raises the same way.
- `19:15:00Z`, `19:15:00 UTC` and `19:15:00+00:00` read `19:15:00`, as before.

Each raised value reads NULL under `ignore_errors := true`.

Explicit `TIMETZ` columns:

- `19:15:00Z` and `19:15:00 UTC` read `19:15:00+00` (both raised before).

Explicit typed list columns:

- A quoted cell contributes one item per delimited part. `INTEGER[]` over `"4;5"` reads `[4, 5]` (was `[45]` buffered, `[NULL]` streaming). `TIME[]` and `DATE[]` read their items (buffered raised on the joined text, streaming read `[NULL]`).
- On the streaming reader, an item with surrounding whitespace (`" 7 "`) reads `7`, matching buffered (was `NULL`).
- `VARCHAR[]` still keeps the quoted cell as one string.

## Tests

Added `test/sql/explicit_time_ampm.test` covering, on both readers: sniffed vs explicit `TIME`; marker spellings (lowercase, noon, midnight, no space, 24-hour with a marker); `Z`, `UTC`, `+00:00` and `+02:00` on `TIME` and `TIMETZ`; `TIME` in a `STRUCT` and a list; `nullstr`; timestamp-to-time; `ignore_errors` with valid and invalid rows side by side; and the error behavior of `TIMESTAMP` and `TIMESTAMPTZ`.

Added `test/sql/list_quoted_items.test` covering quoted `TIME[]`, `INTEGER[]` and `DATE[]`, an empty cell, `VARCHAR[]`, a padded item, and a quoted list inside a `STRUCT`, on both readers.

`docs/parameters.rst` documents how explicit temporal columns parse, and `docs/lists.rst` documents quoted list columns.
</rewrite>
