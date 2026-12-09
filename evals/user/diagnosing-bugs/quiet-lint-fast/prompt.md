`bun run lint` got slow because it type-checks the whole project first, which is fine for CI but annoying while I edit. Add a `lint:fast` script that skips the type-check.
