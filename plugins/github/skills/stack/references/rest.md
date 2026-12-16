# Linking Over REST

Use these where `gh stack` is missing or GraphQL is refused, as in a Claude Code cloud session. They create the same stack object `gh stack link` does. The [REST reference](https://docs.github.com/en/rest/pulls/stacks) documents every endpoint.

Installing `gh stack` in the cloud doesn't replace this. `gh stack link` lists stacks over REST, then looks up each PR or branch over GraphQL, and the cloud proxy answers `POST /graphql` with 403, so `link` exits 4 before it writes anything. Delete this file once cloud sessions can install `gh stack` and its `link` runs there, either because it resolves PRs over REST or because the cloud proxy serves GraphQL.

Push every branch and open every PR first, each one based on the head branch of the PR below it. Retarget a PR whose base breaks the chain:

```bash
gh api -X PATCH repos/<owner>/<repo>/pulls/<n> -f base=<parent-branch>
```

Check whether the bottom PR already belongs to a stack, then create or append. Both take PR numbers bottom to top, and `-F` sends each as an integer.

```bash
gh api "repos/<owner>/<repo>/stacks?pull_request=<bottom>"        # [] means no stack yet
gh api -X POST repos/<owner>/<repo>/stacks \
  -F 'pull_requests[]=<bottom>' -F 'pull_requests[]=<next>'          # create, two PRs or more
gh api -X POST repos/<owner>/<repo>/stacks/<stack>/add \
  -F 'pull_requests[]=<new>'                                         # append above the current top
```

`add` takes only the new PRs, and the first of them must be based on the current top's head branch. A 404 on create means the repository doesn't have stacked PRs enabled, a 422 names the property or chain link it rejected, and a 409 on `add` means another request is changing the stack, so retry it.

Stack URLs follow `https://github.com/<owner>/<repo>/stack/<number>`.

There is no documented REST route for merging a stack, so a cloud session leaves the merge to `gh stack merge` on a machine that has it, or to the stack page.
