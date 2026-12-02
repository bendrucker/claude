---
paths:
  - "plugins/*/styles/**"
  - "plugins/*/.vale.ini"
---

# Vale Styles

A rule is worth keeping while it is deterministic, fast, and improves the text it flags. That value outlives any one model generation, so a rule retires when its hits stop reading worse than their rewrites.

Calibrate before adding, widening, or keeping a rule. Sample its hits from the session corpus and the voice baseline, and judge each in context: would the rewrite read better? Precision on that judgment decides the rule, for `prompting` through its precision eval. A rule that flags the user's own writing still ships when the flagged spans read worse, because the user wants some patterns gone from their writing too. Lift, the model rate over the baseline rate, only ranks which candidates to judge first. Then read the rule's hits across the repo. Drop a token that never fires, and one whose judged hits mostly read fine. Each rule's header carries the `evidence:` behind it and a `retire when:` condition stated against judged precision or a dead pattern, never against a rate falling to the voice baseline.

## Severities

A rule's level states what a reader of its alert should do and the judged precision it needs: the share of sampled hits, by any author, that read better rewritten.

| Level | Precision | Where it reports | Expectation |
| --- | --- | --- | --- |
| `error` | 0.9 or more | Hook, and denies an outgoing message | Fix each one |
| `warning` | 0.7 or more | Hook | Fix each one unless it is wrong for this text |
| `suggestion` | 0.2 or more | `writing:scan` and direct Vale runs only | Judge each one, and apply it where the rewrite reads better |

Judge a hit against the user's bar, which is strict: a hit reads worse unless the flagged words carry meaning the rewrite would lose, such as a concession, or the text quotes the pattern. A plain statement that a sharper construction could replace still counts as a hit.

A rule under 0.2 retires. A noisy rule that catches what the warnings miss belongs at `suggestion`, where a model reviewing one text has the budget to discard the misses. Its `retire when:` names its level's floor.

Match the abstraction, not the instances. Use the form that names the class: a `sequence` rule over part-of-speech tags, a Vale scope, a vocabulary, or a short structural pattern such as a digit tally. A hand-listed word alternation standing in for grammar (determiners, verbs, stopwords, a negative lookahead over exceptions) is the brittle kind. Prefer cutting such a rule down to the part that abstracts, or retiring it, over extending its list.

When an abstraction overfires, keep the narrower rule and record the trial in the commit. A tagger supplies syntax but not meaning, so a rule whose signal lives in which verb was chosen stays a short phrase list or goes.

## Tests

A rule lists its cases under `tests`, and `vale test styles/<Style>` runs them. Project cases in the plugin's `tests/` check what `.vale.ini` decides per file type and message, run with `vale --no-global --config=.vale.ini test tests/`. A case pins one boundary of the rule, so give each variant and each excluded sense its own case.

- `name` states the boundary in a few words, as `flags` or `allows` plus the class of input: "flags the opener mid-sentence", "allows catch as a latch". A failing case prints its name, which should say what broke.
- An `allows` case names the sense or context it excludes.
- `about` holds why the case exists, such as the labeled false positive it came from.
- Use `contains` on the quoted match text when the case is about which span fires.
