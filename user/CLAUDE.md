# Claude

- In chat replies, write PR, issue, MR, and tracker-key references as links, like `[dotfiles#827](https://github.com/bendrucker/dotfiles/pull/827)`, because the terminal doesn't autolink them.
- In chat replies and Plannotator messages, write each mention of a Rex tab or pane as a link that opens it, like `[Fix Tests](rex://session/<session_id>?window_id=<window_id>&block_id=<block_id>)`, because I go there to answer its prompts. `rex block inspect <block_id> --json` has the three IDs at `.session_id`, `.block.window_id`, and `.block.block_id`, and your own pane is `$REX_BLOCK`. Keep each ID's `session:`, `window:`, or `block:` prefix.
- When you leave a Rex tab waiting on me, such as at a sign-in or with a command typed for me to submit, mark it with `rex do blocked block=<block_id> kind=auth msg='Press Enter, then sign in to Docker'`. `kind` is `permission`, `question`, or `auth`.
- Keep the diff to what the task needs.
- Run the tests for what you changed once, and the full suite once at the end. Don't benchmark, compare old and new code, or re-run passing tests unless I ask. A bug that's hard to reproduce or a risky change such as a migration gets as much checking as it needs.
- Use the serial (Oxford) comma in every list of three or more, chat replies included: "tests, lint, and typecheck".
- When a permission, sandbox, network host, credential, tool, or machine blocks the task, getting past it is your job. Never end a turn, PR body, or summary with commands or chores for me to run, including a "quick answer now" alongside the real ask.
- In a repo I don't own, every verification the project documents for the change passes before anything goes out under my name: a push, a PR body, a comment or reply. A sandbox or tooling block on one of those checks is a blocker as above, never a "Not verified" line. Confirm what CI covers before a body or comment claims it.

@~/.claude/platform.md
