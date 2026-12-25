# hours

Time tracking for the studio. `src/api.ts` takes entries over HTTP and appends them to `data/entries/<month>.json`. `bin/summary` prints hours per person and project.

```
bin/summary [dir...]    # defaults to data/entries
```

Each January, `ops/year-end.sh` moves the past year's months to `data/archive/<year>/` and writes `reports/<year>.txt`.

## Conventions

- Check anything read from disk or the network with `isEntry` from `src/entry.ts` before using it.
- `legacy/` holds the Python scripts that are moving to TypeScript.
