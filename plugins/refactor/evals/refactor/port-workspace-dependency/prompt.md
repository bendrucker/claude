`packages/backup` still has its own age parser in `src/age.ts`. Switch it over to `@fleet/duration`, the parser `packages/web` already uses, so we only maintain one.
