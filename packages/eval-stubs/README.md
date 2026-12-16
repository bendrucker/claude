# Eval Stubs

Offline `gh`, `glab`, `rex`, `wt`, `claude`, `ah`, and `terminal-browser` stand-ins for native eval cases, and the git-init preamble their fixtures share.

A suite that uses them lists `packages/eval-stubs` under `stage` in its `suite.yaml`, so `evals/native/run.ts` stages the package at the same repo-relative path as in the checkout. A case's `fixture.sh` then reaches it from its own directory:

```bash
stubs="$(dirname "$0")/../../../../../packages/eval-stubs"
bash "$stubs/install.sh"
source "$stubs/preamble.sh" https://github.com/acme/api-server.git
```

- [`install.sh`](install.sh) bundles [`gh.ts`](gh.ts), [`glab.ts`](glab.ts), [`rex.ts`](rex.ts), [`wt.ts`](wt.ts), [`claude.ts`](claude.ts), [`ah.ts`](ah.ts), and [`terminal-browser.ts`](terminal-browser.ts) into `$HOME/.eval-stubs/` and puts them first on `PATH` through `$HOME/.zshenv` and `$HOME/.bashrc`, the startup files the Bash tool's zsh and bash read in an eval run. The sources import only runtime builtins, since the staged tree has no `node_modules`.
- [`hook-bin/`](hook-bin/) holds `gh` and `glab` shims that `evals/native/run.ts` puts first on the session's `PATH`. A plugin hook's shell reads neither startup file, so the shims forward its calls to `$HOME/.eval-stubs/bin` when the case installed stand-ins, and to the real CLI otherwise.
- [`preamble.sh`](preamble.sh) starts the repo on `main` with the given origin and defines `commit DATE MESSAGE` and `commit_as NAME EMAIL DATE MESSAGE`, which print the new SHA.

## Dispatch stand-ins

`rex`, `wt`, and `claude` let the `dispatch:dispatch` script run without a multiplexer. `install.sh` starts two empty files in the workspace for graders:

- `.eval-calls` gets one line per call, failures included: `<cli> <argv>`, with newlines in a word flattened to spaces. A launched command keeps everything through its last `--` and shows the prompt as `<prompt>`, as in `rex window new -s s relay-x -c /w --json -- claude --name relay-x -- <prompt>`. After a `rex window new` or `split` with `-c <path>`, or a `claude --bg`, a neutral `launch <branch> <path> place=<tab|pane|bg>` line follows the raw call. `<branch>` is the one checked out in `<path>`. A Rex launch ends the line with `title=<label>`, the tab name or `--label`. Then each `permissions.allow` rule in that worktree's `.claude/settings.local.json` logs as `allow <rule>` and each `sandbox.filesystem.allowWrite` path as `sandbox-write <path>`.
- `.eval-briefs.md` gets each elided prompt after a `=== prompt for <session name> ===` line, which no markdown heading inside a prompt can be mistaken for.

- `rex` answers `whoami --json`, `window new`, `split` (distinct `block:eval-<k>` ids), `block inspect … --json` (session `session:eval`), `block call … program_status`, `block call … size` (200 columns), `capture` (empty), `hosts list`, and `ls`. The status state comes from `$HOME/.eval-stubs/session-status`, a bare state or `{"state","kind","msg"}` JSON, defaulting to `working`.
- `wt -C <root> switch` adds a git worktree under `<root>/.worktrees/<branch>` and prints the `--format=json` shape, `existing` when the branch already has one. `pr:<n>` and `mr:<n>` fail.
- `claude --bg` prints a `bg-eval-<k>` id, and `claude agents --json` lists every one as `working`. Other `claude` calls fail.

Everything else fails as offline.

## Page stand-ins

`ah` and `terminal-browser` let a case grade an HTML page the session serves and opens, wherever it wrote the page. Both log to `.eval-calls`. `install.sh --page` starts empty `.eval-page/page.html`, `data.json`, and `bundle.txt`, so a run that opens nothing fails file graders instead of erroring.

- `ah tool page <file>` copies the page into `.eval-page/` through [`page.ts`](page.ts) and prints a `/page/eval-1` URL. It exits 1 on a path that is not an HTML file. `ah message pending` prints each line of `$HOME/.eval-stubs/ah-pending.jsonl`, the held requests a fixture writes as one JSON object per line with an `id`, less those a `message respond <file> done|error <ids>` has answered. `ah message respond`, `window close`, and `server` succeed with no output.
- `terminal-browser open <file>` copies the page the same way, and `open <url>` prints a confirmation. `ls` succeeds.
- `.eval-page/` holds `page.html`, the `data.json` beside the page, and `bundle.txt`: every small text file within two levels of the page's directory, each under a `=== <path> ===` line, leaving out dotfiles, `data.json`, and files git tracks. Each later call to either stand-in copies the last opened page again, so graders see it as it stood at the session's last call.

## Modes

- **Snapshot**: the fixture writes `$HOME/.eval-stubs/meta.json` describing one pull request (`repo`, `pull`, `reviews`, `threads`, optional `checks`) or merge request (`host`, `project`, `mr`, `versions`, `discussions`, and optional `related` MRs such as the rest of a stack), plus `root` and the SHAs it committed. The `Meta` types in `gh.ts` and `glab.ts` define the fields. Diffs, commits, and file contents come from the scaffolded repo. Every write is refused, including `glab mr note create|resolve|reopen|draft`, so a grader sees the attempt. `glab` also logs each write to `.eval-calls` as `glab <argv>`, and with `acceptWrites: true` in `meta.json` answers it with empty output instead, for a case whose script must get past its writes. `glab mr list` lists the snapshot MR and the `related` ones, filtered by `--source-branch`, `--target-branch`, and `--merged`, `--closed`, or `--all`. `glab api` expands `--placeholder key=value` into one percent-encoded path segment before matching, serves `repository/branches/<name>` for one segment, and prints one item per line for `--output ndjson`.
- **Echo**: with no `meta.json`, `gh pr create|edit`, `glab mr create|update`, and `glab mr|issue note`, and a `glab api` POST to a notes or discussions endpoint (reading `-F body=@<path>` and a JSON `--input` as glab does) print the title and body between `PR-TITLE:`, `PR-BODY-BEGIN`, and `PR-BODY-END` lines, then the URL. Every other command fails as offline.

`install.sh --check <module>` bundles a module whose default export maps a create or edit body to verdict lines, which echo mode prints after the URL and writes to `.eval-verdicts` in the run's working directory, replacing the previous call's. A `{ source: file, path: .eval-verdicts }` `regex` grader then scores the run in-run, unaffected by output the session pipes through `tail` or `head`. `install.sh` starts the file empty, so a run with no counted call fails those graders instead of erroring. A `--dry-run` or a body under three words is a probe and records nothing. A `--body-file` that can't be read fails the call with gh's error and prints no verdicts. `--offline` makes create and edit print only those lines and fail as offline, for a case graded on the drafted reply. [`pr-body/limits.ts`](../../plugins/pull-request/evals/pr-body/limits.ts) and [`note-body/check.ts`](../../plugins/gitlab/evals/note-body/check.ts) are the checks. The module and anything it imports must be staged, with their dependencies resolvable from a staged plugin's `node_modules`.

## Tests

```bash
bun test packages/eval-stubs
```
