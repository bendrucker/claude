# Replacing Homegrown Code With a Library

Replace every copy of the hand-roll rather than consolidating the copies first. To search a repository for candidates, use the `candidates` skill.

## Decide

Replace when the code implements a format or protocol with a spec, escapes or encodes anything that reaches a shell, regex, HTML, or SQL, coordinates concurrency, retries, or timeouts, or has already needed fixes for inputs nobody anticipated.

Keep the homegrown code, and say why, when it is a total function over a small input domain the code fully controls, when the project bars new dependencies in that location, or when the closest library's semantics fit worse than the code it replaces.

Prefer the standard library at the project's minimum supported version, then a runtime builtin, then a package already in the lockfile, then a new, maintained package.

## Oracle

Run both implementations. Classify and report each disagreement:

- **Homegrown bug.** The library follows the spec and the old code did not. Callers see a change, so the row needs the user's sign-off.
- **Relied-on quirk.** A caller depends on the old behavior. Reproduce it in a thin wrapper around the library, named for what callers need.

Delete the homegrown implementation and the tests of its internals. Keep the tests that call it through its callers.
