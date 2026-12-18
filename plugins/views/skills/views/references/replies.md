# Review Replies

Drafted replies to a pull request's review threads: each thread's comment, the session's reply, and whether a commit fixed it. The user edits a draft in place and chooses per thread to post and resolve, post and leave open, or skip, then sends every choice at once. It fits a turn that ends after working through review feedback, since replies go out under the user's name.

## Build

```sh
mkdir -p tmp/views/replies
cp <skill-dir>/assets/replies.html tmp/views/replies/view.html
bun <skill-dir>/scripts/embed.ts tmp/views/replies/view.html tmp/views/replies/data.json
```

Write a `gen.ts` that reads the open threads with the `github:pr-comments` skill's commands and joins the session's drafts by thread id, per [Files](../SKILL.md#files). [`assets/examples/replies.json`](../assets/examples/replies.json) is a filled example.

- `title`, `pr`: the repository and the PR number.
- `threads[]`: `{ id, author, path, line, kind, commit, comment, reply, proposed }`. `id` is the review comment id the reply goes under. `kind` is `fixed`, `declined`, or `answer`. `commit` is the short SHA of the fix, for `fixed`. `comment` is the reviewer's text, cut to its first two sentences. `proposed` is `resolve`, `post`, or `skip`.

Propose `post` for a thread that pushes back, so the reviewer can answer before it closes.

## Presses

| Action | Value | Do |
|--------|-------|----|
| `reply` | `{"pr":87,"replies":[{"id":"c-2101","action":"resolve"},{"id":"c-2104","action":"post","text":"…"}]}` | Post each reply under its thread, resolve those marked `resolve`, and skip the rest |

A reply carries `text` only when the user edited it. Post that text as written. Without `text`, post the session's own draft for that thread.
