# @bendrucker/claude-vale-runner

Run [Vale](https://vale.sh) over files and read its alerts. The package is published as TypeScript source and runs under Bun. It expects `vale` on `PATH`.

```ts
import { lint } from "@bendrucker/claude-vale-runner";

const alerts = await lint(paths, { config: ".vale.ini" });
for (const [path, found] of alerts) {
  for (const alert of found) {
    console.log(`${path}:${alert.Line}:${alert.Span[0]} ${alert.Check} ${alert.Message}`);
  }
}
```

## Functions

- `lint(paths, options)` returns the alerts for each file, keyed by Vale's cleaned path. A file without alerts is absent. `options.glob` is Vale's `--glob`, which filters the files read under a directory. It ignores the global Vale config and runs `options.batch` paths at a time, 400 by default. When a batch fails it bisects to the failing file, then throws, or calls `options.onSkip` when one is given.
- `vale(args)` returns Vale's stdout for any arguments. It throws when the binary is missing or Vale exits with a runtime failure.

## Types

`Alert` is the Zod schema for one alert in Vale's JSON output. `Action` holds the fix Vale suggests, on rules that define one.
