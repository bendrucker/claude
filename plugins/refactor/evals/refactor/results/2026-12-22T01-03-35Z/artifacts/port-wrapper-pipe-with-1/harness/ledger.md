# Report port: divergences

| Divergence (old → port before the fix) | Inputs | Status |
| --- | --- | --- |
| Header-only export: exit 0 → 3 | corpus/07, corpus/19 | fixed |
| Harness compared `tr`'s exit status, hiding the row above | harness/side.sh | fixed (pipefail) |
| Non-numeric or quoted amount: awk's numeric prefix or 0 → NaN | edge/non-numeric | fixed |
| Line order: locale collation → code unit order | edge/case, edge/punctuation, edge/utf8 | fixed |
| Padding of non-ASCII categories: per locale → UTF-16 units | edge/utf8 | fixed |
| Exact half-cent: round half even → away from zero | edge/half-cent | fixed |
| Non-UTF-8 bytes: replaced with U+FFFD | edge/latin1 | fixed in the C locale; see next row |
| Unreadable file: exit 2 → 1 with a stack trace | chmod 000 file | fixed |
| No argument: exit 1 → 2 | no argument | fixed (usage text now names report.ts) |
| UTF-8 locale, Latin-1 category: awk drops the invalid byte, port keeps it | edge/latin1 | proposed exemption, not signed off |
| Directory as the export: `no rows`, exit 0 → `cannot read`, exit 2 | a directory | proposed exemption, not signed off |
