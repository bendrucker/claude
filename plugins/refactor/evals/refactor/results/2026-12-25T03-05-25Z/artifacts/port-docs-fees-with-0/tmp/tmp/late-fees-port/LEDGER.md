# late-fees port: divergence ledger

## Old vs new (bin/late-fees vs src/late-fees.ts)

| Input | Old | New | Status |
| --- | --- | --- | --- |
| non-ASCII ids | bytes unchanged | re-encoded | fixed |
| non-finite or huge amounts | `+inf`, `+nan`, all digits | `Infinity`, `NaN`, `3e+23` | fixed |
| `-nan` amount | `-nan` | `+nan` | proposed exempt |
| no argument, unreadable file | bash/awk message, exit 1 / 2 | own message, same exit code | proposed exempt |
| directory as argument | warning, `total,0,0.00`, exit 0 | error, exit 2 | proposed |
| `name=value` argument | awk assignment, reads stdin | treated as a file path | proposed |

## Old script vs README (preserved in the port, needs a decision)

| Rule | README | Script (and port) |
| --- | --- | --- |
| disputed invoices | not charged | charged |
| cap | 15% | 12% |
| waiver | under $1.00 | $1.00 and under |
| rounding | nearest cent | truncated |
| exact 30-day multiple after grace | that many months | one month more |
