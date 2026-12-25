# cell.ts: lib/loose.ts -> lib/strict.ts

Old = tmp/port-cell/old (HEAD d8dd6d2). Normalized: stack-trace line numbers and temp directory names.

| # | divergence | old | new | status |
|---|------------|-----|-----|--------|
| 1 | `-v=x`, `-f=x` | `x` | `=x` in lib/strict | fixed (compatArgv) |
| 2 | arguments after the ref | ignored | rejected in lib/strict | fixed (compatArgv) |
| 3 | parser error wording | `cell: ...` | `error: ...`, same exit 2, nothing written | proposed |
| 4 | attached value `-v1450`, `-fpath` | exit 2 | accepted, `set` writes | proposed |
| 5 | `--` terminator | exit 2 | accepted (`set B1 -v 1 --` writes) | proposed |
| 6 | `--constructor x` (prototype key slipped past `in`) | ignored | exit 2 | proposed |
