# Merging Duplicate Copies

Each copy is the *oracle* for its own callers. When the copies reimplement a solved problem, such as escaping, parsing, or retries, replace each with a library instead, following [upstream.md](upstream.md).

Find every copy first, searching for the behavior as well as identical text, and record each with its callers. Run every copy and the shared version over the union of inputs the callers pass. Each disagreement between copies is a ledger row:

- **Drift.** One copy has a bug or a stale rule the others fixed. Pick the behavior to keep with a stated reason, never by majority, and get the user's sign-off, because callers of the losing copy see a change. With nobody present, mark the row proposed and finish the merge and the harness run anyway.
- **Variation.** Callers need different behavior. Make it a parameter named for the reason the callers differ.

Leave the copies separate, and say so, when the parameters outnumber the lines the merge removes.

Place the shared version by the rules in [split](../../split/SKILL.md#placement). Delete each copy in the change that moves its last caller.
