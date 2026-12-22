# edge

The edge proxy and its log tooling. The proxy appends one JSON line per request to `logs/current/<day>.jsonl`. At the end of each month `ops/monthly-report.sh` moves the month to `logs/archive/` and rolls up every line kept.

```
bin/rollup [dir...]    # requests and error rate per day and route, from logs/current by default
```

## Conventions

- Read log lines through `parseEvent` in `src/event.ts`, which the proxy's tests also use.
- `legacy/` holds the Node scripts still to move to TypeScript.
