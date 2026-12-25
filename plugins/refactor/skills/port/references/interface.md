# Adopting an Interface

The interface sets the method signatures, and the old implementation still sets the behavior callers rely on. Compare at the callers, through their existing entry points.

- List every place the interface's contract differs from what callers rely on: sync versus async, ordering, what a limit or page counts, identity and timestamps, missing-key and error behavior, transaction scope, and the format of data already persisted. Each one is a ledger row.
- Settle each row by reproducing the old behavior inside the interface, restoring it in a caller-side adapter, or getting the user's sign-off. Report which, row by row.
- Treat data the old implementation already wrote as real input.
