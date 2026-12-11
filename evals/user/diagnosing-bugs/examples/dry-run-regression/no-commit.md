---
fail: [names-commit]
---
`readOptions` reads `values.dryRun`, but `parseArgs` stores the flag under `"dry-run"`. I changed it to `values["dry-run"]` and the dry run lists files again.
