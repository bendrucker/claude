---
name: port
description: Load before changing code in any port, migration, or cutover, even when the request never says "port", and whenever an existing script, service, or module is retired because a newer implementation does its job. Covers rewriting in another language, switching libraries, implementing a framework's interface in place of a handwritten class, replacing homegrown code with a package, merging duplicate copies, and cutting callers over. Not for a deliberate behavior change such as a bug fix or a new option, and not for a database schema.
argument-hint: "[<what is being ported>]"
---

# Port

Port `$ARGUMENTS`, or the implementation the user named, so that every caller sees the same behavior from the new code as from the old. While both exist, the old code defines correct, ahead of the spec, the docs, and the test suite.

1. Find every caller and gather the inputs they pass: scripts, cron and CI jobs, docs, config, stored data the old code wrote, and logged invocations.
2. Run old and new on those inputs and diff exit code, stdout, and stderr, or what callers observe for a library. Record nondeterministic or side-effecting calls once and replay them to both sides. For commands over input files, use the bundled runner, which groups the differences into a ledger. `--stdin` replaces the `{}` path, and `--normalize <regex>` masks a field:

   ```sh
   bun ${CLAUDE_PLUGIN_ROOT}/skills/port/scripts/diff-run.ts --old '<old command> {}' --new '<new command> {}' --out tmp/<task> <inputs...>
   ```

3. Fix each difference in the general code path, never with a special case for one input. When the new library lacks behavior a caller relies on, reproduce it in a thin wrapper and finish the port. An intended change, a masked field, or a loosened test or harness needs the user's sign-off. With nobody present, finish the rest and lead the report with the proposed changes.
4. Report the match rate, the input count, and every remaining difference. Keep the old implementation and the harness until the user approves cutover.

A harness wrapper exits with the implementation's own exit code. One that prints the code to stdout lets a signed-off exemption for one exit change hide the others.

When the target is an interface someone else defines, compare at the callers and settle each contract difference: sync versus async, ordering, what a limit counts, identity and timestamps, missing-key and error behavior, and the format of persisted data.

- A library, package, or runtime built-in replacing code the project wrote itself: read [references/upstream.md](references/upstream.md).
- Several copies becoming one shared version: read [references/dedupe.md](references/dedupe.md).
- The same change across many units, such as scripts or call sites: read [references/scale.md](references/scale.md).
- A production service with live traffic, private payloads, or a long dual run: read [references/production.md](references/production.md).