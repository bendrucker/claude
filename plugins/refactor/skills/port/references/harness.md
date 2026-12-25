# Harness Detail

- **Checkpoints.** Wrap each implementation in a small command that prints an intermediate stage as JSON. The first checkpoint that differs locates the bug, and a divergence early in the pipeline masks the ones after it.
- **Wrappers.** A wrapper exits with the implementation's exit code. One that prints the code to stdout turns every exit change into one digit-masked fingerprint, so exempting one exempts them all.
- **Generated inputs.** When both sides can be called in one test process, write a property test asserting they agree on generated inputs.
- **Failing inputs.** An input that fails the same way on both sides compared nothing. Check that each input reaches the code it is meant to exercise.

## Review

Before reporting done, read the whole diff for changes that make the harness match without making the port correct: a branch keyed on one input value or file name, a change to the harness or its recorded replays, and a test whose expected value, error type, or negative case changed. Each is a ledger row until a general fix or a sign-off closes it.
