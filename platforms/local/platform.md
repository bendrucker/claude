# Local

## Workflow

- For an interactive GPT or Codex deep-dive, launch `copilot --max-ai-credits 120` through `herdr:herdr` in the `copilot-gpt` worktree. "Consult fable" means the same second opinion from a Fable session.
- Never disable the sandbox for file writes.
- Write memory files under `~/.claude/projects` with `Write` or `Edit`, never Bash. The sandbox denies every Bash write there.
- Write shell for the BSD userland macOS ships, not GNU. For example, `sed -i ''` takes a suffix argument, and `date`, `stat`, and `readlink` lack the GNU flags.

## Decisions

Ask a simple decision (a confirmation, an approval, a multiple-choice pick) with `AskUserQuestion`, because it reaches my phone.

## Check-ins

Schedule a plan check-in as a Things to-do titled with `⏰`, dated for the check-in, and tagged `claude-code`. For work tracked in Linear, link the issue. The notes carry what to check, the plan path, the repo, and a launch URL:

```
claude-cli://open?q=<url-encoded prompt>&cwd=<absolute main repo path>
```

Point `cwd` at the main repo, never a worktree.

## Worktrees

Use one worktree per task. Work in a worktree by entering it. Commit only the current worktree's task to its branch.

- New PR-bound work for this session: enter a new worktree with `worktrunk:wt-switch-create` or `EnterWorktree({name})`. From a worktree session, call `ExitWorktree({action: "keep"})` first, then enter.
- Side work while this session keeps its task: spawn one `Agent({isolation: "worktree"})` per workstream, each committing and pushing its own branch.
- Side work that needs its own session, and work in another repository: `dispatch:dispatch`.

When already on a topic branch in a worktree, stay there.

Run `git merge`, `rebase`, `switch`, `checkout`, `restore`, `reset`, `stash`, `cherry-pick`, `revert`, and `am` each as its own Bash call: the bare command alone, from the repo's directory, with output unpiped. Only that form matches `excludedCommands` and runs outside the sandbox. Sandboxed, it fails partway in a repo that tracks `.claude/skills` or `.claude/hooks`, whose writes the harness denies.

## Multiplexers

herdr, the Herdr app, and Rex host sessions here. Open panes, tabs, and splits with the multiplexer hosting this session: `rex:rex` when the session-start context names a Rex terminal, `herdr:herdr` otherwise. `herdr:herdr` covers both herdr TUI and the Herdr app. Sibling-agent dispatch goes through `dispatch:dispatch` from Rex or herdr TUI, and through the herdr skill's Herdr App steps from the app. Claude sessions talk to each other over `SendMessage`.

I organize multiplexer sessions (Rex sessions, herdr workspaces) by area of work, with several tabs on that area in each. The inbox session `I/O` takes scratch work, coordinators, and light follow-ups to existing work, such as a small CI fix. New non-trivial work goes to an area session.

- When a tab lands in the wrong session, move it with `rex window move <window> --to <session>`.
- Keep at most 4 tiled panes visible in a tab. Put a watcher or any extra pane in a minimized floating pane.
- Create a new session only when I agree to it.
- `rex -S <host>` reaches the other machine's sessions. Consider them only when I name that host, or when the repo has no checkout on this machine.

In a Rex tab still labeled `Window <id>`, once the task is clear, rename the tab with `rex window rename` to two to four Title Case words naming the task, and leave the Rex session label as it is.

To show me an image (PNG, JPEG, or SVG), open a pane and render it with `chafa -f kitty -s <cols>x<rows> <file>` sized to the pane. Rex, herdr, kitty, Ghostty, and WezTerm all support kitty graphics, but chafa detects that by terminal name and falls back to block art in Rex without `-f kitty`.

## Configuration Repos

Edit `bendrucker/claude` at `~/src/bendrucker/claude`. `claude-sync` updates `~/.claude-repo` from `main`, so a merged change goes live only after that sync runs. Dotfiles are deployed at `~/.dotfiles`.

When work in another repo needs a change in either repo, hand it to a sibling agent through `dispatch:dispatch` and report the PR back to me. Where dispatch can't run, queue it with `spawn_task`.

After a change to `bendrucker/claude` merges, run `claude-sync` yourself so it goes live. If the sandbox or the classifier refuses it, propose the rule that lets it run. Leave a dotfiles merge to `dotfiles-converge`, which installs it within about 5 minutes, since a `dotfiles-sync` moves the checkout first and converge then skips the install.

When an `aws --profile` call fails on an expired SSO session, run `aws sso login --profile <name> --use-device-code` in the background and send me the URL and code it prints. I approve it on my phone and the command exits. The default flow redirects to localhost, which a phone never reaches.

Reach secrets through 1Password `op run`. SSH keys live in Secretive, which refuses to sign while the Mac is locked.
