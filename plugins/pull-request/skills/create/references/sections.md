# Pull Request Body

What goes in a PR body. Used by the create and update skills.

A reviewer reads the body once, before the diff, to learn what problem the change solves and what it does about it. Write the body that answers those two questions and stop. The diff shows how the code does it.

The body is all the reviewer gets. The reviewer sees only the diff and links that open for them: issues, PRs, permalinks. Describe the change in the repo's own terms.

## Layout

The body is one paragraph of two to four sentences, in this order:

1. The motivation: the problem as the user saw it, in active voice with a concrete subject ("nightly backups to the replica failed for a week before anyone noticed"). State the harm or property plainly ("The log line omits the request path"), never a dramatized outcome. When a check or limit is involved, say what it protects ("to keep secrets out of build logs"). When no failure motivated the change, state the condition it improves ("Error codes were bare integers repeated across the handlers"). Open on this motivation, never on how the system works underneath.
1. What the change does, as "This fixes that by ...", "This adds ...", or "This replaces ...". When the old state explains itself, merge it into this sentence ("This replaces the hard-coded retry count with a config value") and skip the problem sentence.
1. When the change introduces a named piece, how that piece behaves, in one sentence. Describe it by its defining property ("rejects any key not on the list"), not its configuration.
1. When the session measured the failure at the scale where it happens, that one figure, in one sentence.

A change to existing behavior can open instead with two lines, `Before:` and `After:`. They state two conditions the way expected and actual do in a bug report: one short sentence each, with no heading over them and nothing nested under them. The cause, the mechanism, and the evidence go in neither line. When either side needs a second sentence, write the paragraph instead. For example:

> Before: an alert to-do stayed open after its job passed again.
>
> After: the next passing run completes it.

After the paragraph, add at most two short sentences, each holding a fact a reviewer would get wrong without being told. Take them from this list, in order:

- The constraint behind a design choice (why a threshold, default, or limit is set where it is).
- The scope ("Only the CI profile sets the limit.").
- A dependency on another PR.

State it as a plain fact. Estimates, rejected alternatives, rollout steps, and removed tests never fill this line. The evidence sentence from Evidence below comes after these and doesn't count toward the two.

Add a `## Deferred` list only when the change leaves its own goal unfinished, such as a limit raised partway with the next step known. Follow-ups that build on a finished change, and loose ends found during the work, stay out of the body. Write the list under its own heading even when the body has no other section.

Aim for about 60 words. The hook limits listed in the context are hard caps, so draft a few words under each.

## Evidence

Evidence is whatever shows the change's claim is right, so the reviewer can judge it without re-running anything. Its form follows from the claim:

- Screen change: before and after screenshots, or a screencast for motion.
- Performance or size: a table of base, branch, and percent change, with how it was measured.
- Prompt, skill, or model: eval scores against the base with percent change, each run linked. A hill climb's PR follows the `evals:hill-climb` skill's PR body layout instead.
- Bug fix: a link to where it failed, and the repro failing before and passing after.
- Config, infrastructure, or data: a query, count, or plan from the real system, before and after.
- CLI output: the command and its output, before and after.

A change someone sees in an app or page shows screenshots, before and after, at the size where the change shows. A change in motion, such as a drag, a transition, or a loading state, shows a screencast.

> | Before | After |
> | --- | --- |
> | ![before](tmp/picker-before.png) | ![after](tmp/picker-after.png) |
>
> At 390 px wide the date picker opened off screen. It now opens below the field.

Show the strongest one you have from this session or from what the user reported, whatever the kind of change. A live check that something works, or that a step was unnecessary, counts as an observation. Write no evidence only when nothing was observed beyond reading the change, as with most docs edits and renames.

Proof that the edit was made, or that a routine check ran, is never evidence. Leave out the diff, which the reviewer already has, and lint, format, and type-check output unless the change is about them. Add a `Not verified:` line only for a check this change needs that nothing else runs, with the reason. Leave off checks CI runs anyway.

Put a single observation in the body as one plain sentence after the paragraph, naming how it was observed, such as checked live or measured. Credit a check the user reported to the user, since this session didn't see it run. Stated without that, it reads as a claim. Two or more figures or observations go in an `## Evidence` section, after any `## Deferred` list and before the closing reference, and so do screenshots and command output:

- Embed a screenshot or recording by its local path. The create step uploads it.
- Put before-and-after figures in a table, one row per measurement.
- Show each command in a fenced block with its real output, trimmed to the lines that prove the point. Copy commands and output from this session's tool results, marking cuts with `...`. The hook matches every fenced line against the session transcript and denies one it can't find.

Evidence shows results. It never asserts them: "tests pass", "CI is green", "verified locally", and "works as expected" are denied in the section, and so are a ticked checklist and a command with no output. Unrelated output proves nothing, even when it is real. Fenced output is exempt from the limits, while the lines outside it count.

## Selection

The session produces many true facts, and the body states the problem, the change, and the one fact a reviewer needs. A fact gets a sentence only when a reviewer would review the diff differently without it. When a secondary mechanism answers part of the stated problem, give it one sentence saying what it does.

These stay in the session, even when they were hard-won:

- Alternatives you rejected.
- The mechanism: file paths, type names, the type it introduces, what a helper takes, what the query counts, the README it updates.
- Verification that doesn't show the change is right, such as a lint run or a check CI repeats, and claims about what stays byte-identical.
- Cleanup and side fixes in the same diff, including removed tests and sandbox or config fixes the change needed to run.
- Figures for spend, counts, and history, other than the one measurement in the paragraph.
- Follow-ups, bugs, and ideas outside this change's goal. They belong in an issue.
- Caveats and edge cases (empty inputs, name collisions, values aged from a default), threshold estimates, and assurances that change nothing for the reviewer.

## Sentences

- Use the shortest words that state the fact. Fold an elaboration clause into one adjective: "untyped config keys", not "config keys, with no type saying what each one holds".
- State scope and behavior directly ("Only the CI profile sets the limit."), without inverted conditionals ("leaving the flag off keeps the old path") or reassurance ("so nothing changes there").
- Open on the state this change fixes, never on a follow-up. A follow-up fits in one clause at the end.
- Join sentences with plain connectives.
- One fact per sentence. State an effect as its own sentence, not as a ", so ..." tail.
- Give a before/after timing as a percent change plus both raw values ("drops 30%, from 10:00 to 7:00").
- State the behavior the change produces. The hook, API, or field it uses is in the diff.

## Examples

Bodies written by hand for real changes, quoted verbatim:

> When a required provider is passed down to a module, the `terraform_unused_required_providers` rule still reports the provider as unused. This checks all provider configurations _explicitly_ passed into modules and counts those required providers as used.
>
> It remains a lint error to declare a required provider when it is _implicitly_ inherited by the child module, as that declaration is the child's responsibility.
>
> Closes #1189

> Fixes a regression, described in #1450. When evaluating an entry in `required_providers`, this adds a variable (dynamic value) with the provider's name, allowing the evaluation of `configuration_aliases`. This evaluation is looser than Terraform would perform, e.g., `configuration_aliases = [aws.foo.bar]` would presumably be considered valid. References to other providers should still fail.
>
> Closes #1450

## Headings

A heading is two or three words in AP title case, usually a noun phrase. Put the explanation in the prose below the heading.

- Cut qualifying tails (`Structural audit sourced from the hook` → `Structural Audit`), parentheticals (`Context Tier (Soft Reminder Only)` → `Context Tier`), and colon-spliced status (`Not Yet Met: The Live Proof` → `Deferred Proof`).
- Drop context the parent heading already gives, nesting so the child stays bare: under `## Decisions`, `Why Not an N-Gram View in DuckDB` → `N-Gram View`.
- Name the topic, not the question: `What I Didn't Do` → `Deferred`. No `Why`/`What`/`How` headings. Put the why in the prose below.
- Drop articles and trailing clauses from imperatives: `Hide the Inherited --format Flag` → `Hide Inherited --format Flag`.
- No `## Summary` heading outside a template. The first paragraph is the summary.

A heading carrying a comma, a colon, trailing punctuation, a linking verb, a relative clause, or a subject pronoun has become a sentence.
