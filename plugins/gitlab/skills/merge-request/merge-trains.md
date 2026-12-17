# Inspect or Recover a Merge Train

`glab` has no merge-train command, so use the API directly.

```bash
# Active train for the project
glab api "projects/:id/merge_trains?scope=active" | jq '.[] | {iid: .merge_request.iid, status, target_branch}'

# Clear a stuck entry, then re-arm
glab api --method DELETE "projects/:id/merge_trains/merge_requests/<iid>"
bun ${CLAUDE_PLUGIN_ROOT}/scripts/merge.ts <branch> --auto-merge
```

## Requeue After a Failed Train Pipeline

A failed train pipeline drops the MR from the train. Before re-queueing, print its system notes so the transcript shows who queued it and why the train dropped it, which is what auto mode checks:

```bash
glab api "projects/:id/merge_requests/<iid>/notes?sort=asc&per_page=100" | jq '.[] | select(.system) | {author: .author.username, body, created_at}'
```

Re-run `merge.ts <iid> --auto-merge` only when a note by the user (`glab api user`) queued the MR, a later note says the train removed it "because the pipeline did not succeed", and nobody has pushed to it since. Otherwise ask the user.
