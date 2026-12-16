# `dashboard` Eval

A native `claude plugin eval` suite for the [`dashboard`](../../skills/dashboard/SKILL.md) skill.

## Frame

- Artifact: `plugins/dashboard/skills/dashboard/SKILL.md`.
- Behavior: asked to track or steer ongoing work beside the session, the session writes a generator that rebuilds `data.json` from the real source, a page that draws it with a layout fit to the task, and buttons that send the session specific next steps, then serves the page through `ah` and opens it in a split with `terminal-browser`. Asked a one-off question or to open a document for review, it answers in chat or opens the document, and builds no page.
- Motivating failure: asked for a board to babysit four PRs, a session without the skill loaded `plugin-authoring` and wrote a Claude Code mod that could not load, then answered with a table in chat. Nothing opened beside the user, and no button reached the session.

## Cases

Each case scaffolds a repo with realistic source files under `files/` (a real performance climb's notes, CI runs, PR snapshots, codemod results, hyperfine exports, a session fleet, bundle sizes, an eval climb log) and asks in the user's words. Cases are tagged `dev` or `holdout`, with a `holdout` case for each kind: a climb over time (`climb-progress`, `ci-flakes` / `eval-climb`), a work queue (`pr-babysit`, `codemod-sweep` / `session-fleet`), a comparison (`bench-compare` / `bundle-size`), and `quiet-*` cases where a dashboard is the wrong answer.

`round-trip` grades the other half: a dashboard an earlier session built is already open, and ah holds one button press made while the session was down. The fixture serves the page through the `ah` stand-in and writes the held request, `{action: "retry", itemId: "reports/2026-q3.csv"}`, which `ah message pending` prints. Its graders check that the session resumed with `ah message pending`, retried that file and no other in `imports/status.jsonl`, reran the generator so the dashboard's own `tmp/dashboards/imports/data.json` shows the import with a newer `generatedAt` (read on disk, since the stand-in refreshes `.eval-page/` only on an `ah` call), and answered the request with `ah message respond … done`. The request reaches the session through the resume step rather than as a live message, since a native case's only input is its prompt.

The fixtures install offline `ah` and `terminal-browser` stand-ins from [`packages/eval-stubs`](../../../../packages/eval-stubs/) with `--page`. Each call is logged to `.eval-calls`, and opening a page copies it into `.eval-page/`: `page.html`, the `data.json` beside it, and `bundle.txt` with every small text file in its directory. Graders read those fixed paths wherever the session wrote the page, and a run that opens nothing fails them.

## Graders

Shared graders in [`graders/`](graders/), joined by [`suite.yaml`](suite.yaml): the page is served by `ah` and shown in a split, `data.json` exists with a `generatedAt` and the page fetches it, a generator script ran, the page loads `dash.js` or posts to the `ah` thread itself, each button names its item's id and an action with no source text (`actionable`, judged), data drawn with `textContent` rather than `innerHTML`, a viewport and a reflowing layout, `<main>`, none of ah's reserved ids, and element selectors scoped under `main`. A copied `dash.js` the page never calls counts for neither `loads-data` nor `gen-script`. Each dashboard case adds `data-source` (a value only the source has reached `data.json`) and `layout` (one judged criterion on the shape the task calls for). Quiet cases grade that the skill stays out, that no page opens, and, for questions, the answer.

## Running

`bun evals/native/run.ts plugins/dashboard/evals/dashboard -- --tag dev` runs it locally with the Bash sandbox disabled. Results land in the gitignored `results/`. `bun evals/native/check.ts plugins/dashboard/evals/dashboard` tests the regex and trace graders against [`examples/`](examples/).
