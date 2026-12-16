Before: `review:human` opens the diff in file order and ends on one line naming the surface.

After: it first lists files, hunks, or document sections riskiest first, each with what breaks if wrong.

Routine edits like renames, formatting, and lockfiles collapse into one last line. The ranking is Claude's own judgment, since inspect, the tool behind the idea, needs a Rust build from git.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
