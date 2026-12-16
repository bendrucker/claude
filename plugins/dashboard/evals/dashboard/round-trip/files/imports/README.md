# Reports backfill

Loads each quarterly CSV under `reports/` into the warehouse. `status.jsonl` holds one line per file: its status (`imported` or `failed`), how many attempts it took, and the last error.

Retry one file: `bun imports/run.ts reports/<file>.csv`. It reruns the load and rewrites that file's line in `status.jsonl`.
