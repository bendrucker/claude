# Divergences: src/env.ts (hand-written) vs parseEnv wrapper, Bun 1.4.4

Real inputs: 6/6 match. Generated inputs: 1068/1512 match.

| Divergence | Example | Old | New | Generated | Status |
|---|---|---|---|---|---|
| Text after a closing quote | `K="a" # c`, `K="a"b"` | `"a" # c`, `a"b` | `a`, `a` | 90 | proposed |
| Non-breaking space around an unquoted value | `K=<U+00A0>n` | trimmed | kept | 30 | proposed |
| Name that is empty, or has a space or `#` | `=x`, `my key=x`, `K#=x` | kept | dropped | 324 | proposed |

Fixed in the wrapper: first key wins, `${NAME}` expansion, literal `#`, `\` and backticks.
