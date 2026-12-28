# settings.json Entries

Why each sandbox grant and hook in `settings.json` exists and what would retire it. Nothing here auto-injects. [`.claude/rules/settings.md`](../.claude/rules/settings.md) carries the rules that govern an edit and links here.

## Hosts

Sandbox entries live in `user/settings.json` and `WebFetch` grants in `managed/settings.json` unless noted. `sandbox.network.allowedDomains` opens a host to sandboxed Bash. A `WebFetch(domain:...)` permission lets the `WebFetch` tool fetch it without a prompt, and the sandbox also admits it. A host gets a `WebFetch` entry only when the session index shows the tool fetching it, and an `allowedDomains` entry when a CLI reaches it.

- Package registries: `registry.npmjs.org` and `pypi.org` (both), `www.npmjs.com` (`WebFetch`), `rubygems.org`, `proxy.golang.org`, `sum.golang.org`, `bun.sh`, `crates.io`, `index.crates.io`, `static.crates.io` (`allowedDomains`), and `community-extensions.duckdb.org` (both, the DuckDB `markdown` and `yaml` extensions, fetched on first `INSTALL ... FROM community`).
- Docs: `platform.claude.com`, `code.claude.com`, `modelcontextprotocol.io`, `pkg.go.dev`, `bun.com` (`WebFetch`).
- Source and credentialed APIs, `WebFetch` and `allowedDomains` both: `github.com`, `raw.githubusercontent.com`, `api.github.com` (`allowedDomains` through `*.github.com`), `gitlab.com`, `claude.ai`, `*.greptile.com`, `*.coderabbit.ai`.
- Credentialed APIs no tool fetches, `allowedDomains` only: `api.individual.githubcopilot.com`, `api.linear.app`, `api.anthropic.com`, `api.cloudflare.com`, `dash.cloudflare.com`.

`auth.docker.io` (`allowedDomains`) is Docker Hub's token endpoint. `docker pull` and `docker run` fetch images from inside the Docker Desktop VM, outside the sandbox proxy, so they don't need a host. `docker buildx build` is different. The CLI answers BuildKit's auth callback itself, so a sandboxed build from a Docker Hub base image fails `failed to fetch oauth token: Post "https://auth.docker.io/token": Forbidden`. The host exchanges credentials for pull tokens and doesn't accept uploads. A base image already in the local cache doesn't trigger an auth request, so `ghcr.io` stays ungranted. Add it if a sandboxed build of an uncached GHCR image is denied. **Drop it** alongside the Docker socket.

`gh` redirects some downloads to hosts outside `api.github.com`. `gh run view --log` and `--log-failed` fetch from `results-receiver.actions.githubusercontent.com`, and `gh release download` from `release-assets.githubusercontent.com`. Both serve signed, short-lived URLs that `api.github.com` hands out. `gh run download` fetches artifacts from Azure storage accounts named `productionresultssa<n>.blob.core.windows.net`, so it needs `*.blob.core.windows.net`. That wildcard is exfil-capable: anyone can create a storage account under it and hand out a writable SAS URL. **Narrow it** if GitHub moves artifacts behind a `githubusercontent.com` host. **Drop it** if no session downloads run artifacts. Without it `gh run download` fails at the proxy while `gh run view --log` still works.

`*.github.com` (`allowedDomains`) admits the GitHub subdomains `gh` and its extensions call, such as `api.github.com`, `uploads.github.com` (`github:attach`), and `cafe.github.com` (`gh stack`). GitHub runs them all under the `gh` login `api.github.com` already writes with. The wildcard doesn't match the apex, which keeps its own `github.com` entry. **Narrow it** to named subdomains if GitHub starts serving user-controlled content under `github.com`. The grant is working while `sandbox_violations` for `github.com` subdomains stay at zero.

`registry.terraform.io` and `releases.hashicorp.com` let a sandboxed `terraform init` resolve and download public providers. `files.pythonhosted.org` serves the wheels that `pypi.org` indexes, so `pip download` and `pip install` fail without it even with `pypi.org` granted. All three are read-only distribution hosts. **Drop the Terraform pair** when no repo in rotation runs `terraform init` sandboxed.

`api.anthropic.com` accepts uploads and is the known exfil-capable host. It stays because the agent needs the model API.

`gitlab.com`, `*.greptile.com`, and `*.coderabbit.ai` are exceptions to the secrets-outside-the-sandbox rule. `glab`, `greptile`, and `coderabbit` each keep an OAuth token in a sandbox-readable file (`~/.config/glab-cli/config.yml`, `~/.greptile/auth.json`, `~/.coderabbit/auth.json`), and all three hosts accept uploads, so the token is exfiltrable through any allowlisted host. Granted so the CLIs run sandboxed rather than escaped.

`api.cloudflare.com` and `dash.cloudflare.com` are the same exception for `wrangler`, whose OAuth login sits in `~/.config/.wrangler/config/default.toml`. `api.cloudflare.com` serves every API call and accepts uploads (deploys, D1 writes, R2). `dash.cloudflare.com` serves only the token refresh at `/oauth2/token`. The access token lasts an hour, so without the refresh host any sandboxed `wrangler` call past that hour fails as not logged in. `sparrow.cloudflare.com` is wrangler's telemetry and stays denied, which wrangler tolerates. The refresh host depends on the `~/.config/.wrangler/config` write grant below. **Drop both** when no repo in rotation deploys to Cloudflare and `cf` is gone.

`oidc.us-east-1.amazonaws.com`, `portal.sso.us-east-1.amazonaws.com`, and `sts.us-east-1.amazonaws.com` (`allowedDomains`) let a sandboxed `aws --profile` call authenticate: SSO token refresh, role credentials from the SSO portal, and STS for identity checks and chained roles. Another SSO or STS region needs its own hosts. `aws:*` doesn't cover these calls, because Claude Code drops the escape from any `aws` command that passes `--profile`. Without the hosts the call fails `Failed to connect to proxy URL` at `oidc`. Any AWS endpoint accepts requests signed by any account, so these hosts carry small payloads (an assume-role session name) to an attacker who supplies their own keys. The bulk-capable hosts (`ec2`, `ssm`, `ssmmessages`, `secretsmanager`, S3) stay out of the allowlist, and a call that needs one names it in `allowed_domains` (see [Escaped Commands](#escaped-commands)). The hosts depend on the `~/.aws` write grants below. **Drop all three** when no sandboxed command uses an AWS profile. After removal `aws sts get-caller-identity --profile <name> | cat` fails at `oidc` again.

`api.individual.githubcopilot.com` is the Copilot CLI's model API, which the `github:copilot` skill's `review.ts` drives sandboxed. Without it every run dies at startup with `Failed to load models`. It receives the diff under review, so it accepts uploads, and the token it takes is the same `gh` login the sandbox can already read. `telemetry.individual.githubcopilot.com` stays denied, which Copilot tolerates. An `individual` host serves only Copilot Individual plans, so a Business or Enterprise login reaches a different subdomain. **Drop it** when no skill runs `copilot` sandboxed. This probe fails before inference at zero credits, and it passes when it prints `Model "no-such-model-probe" ... is not available`:

```
COPILOT_GITHUB_TOKEN=$(gh auth token) HOME=~/.cache/claude/copilot-home copilot --model no-such-model-probe -p ok
```

`docs.anthropic.com` (`WebFetch`) is the legacy host that 301-redirects to `code.claude.com`. The grant buys only the first leg of the redirect. **Drop it** when this stops returning a 3xx to a host already listed:

```
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://docs.anthropic.com/en/docs/claude-code/settings
```

`www.schemastore.org` (both) is granted in `.claude/settings.json` instead, because only this repo fetches it, through `schemas/overlays/sources.json`. It is unauthenticated and read-only. **Drop it** when no overlay resolves its base live, which happens only if the upstream-backed schemas become hand-authored or vendored. See [`schemas.md`](../.claude/rules/schemas.md).

```
jq -r '.schemas[].url' schemas/overlays/sources.json | grep schemastore.org
```

An allowlist entry alone is not enough for a Node CLI. The sandbox blocks Node's `dns.lookup` for every host, so a plain `greptile whoami` fails `ENOTFOUND` before the allowlist is consulted. `NODE_USE_ENV_PROXY=1` in `env` is what makes it work: Node 24 honors the `HTTPS_PROXY` the sandbox already exports, and that proxy enforces the same allowlist. It is inert outside the sandbox and below Node 24. **Drop it** when this succeeds:

```
env -u NODE_USE_ENV_PROXY greptile whoami
```

## Write Paths

`filesystem.allowWrite` takes scratch, cache, and worktree paths that tools must mutate, never credential stores or broad home-directory globs. A missing grant surfaces as a bare `Operation not permitted` that names neither the sandbox nor the rule.

Three grants are deliberate exceptions to the credential-store clause. Each holds a token beside state the CLI rewrites on every run, so a file-level grant fails:

- `~/.greptile`: `auth.json` beside `reviews.json`, both written by `greptile review`. The grant covers the directory because the CLI chmods it, which a file-level grant leaves failing at `EPERM`. The added risk is tampering with a token already exfiltrable through the egress grant above. **Narrow it** to `~/.greptile/reviews.json` once a sandboxed `greptile review` stops dying on the directory `chmod`.
- `~/.coderabbit`: `auth.json` beside local state. Without it `coderabbit doctor` reports `[fail] Storage` and a review hangs for many minutes before dying rather than failing fast. **Drop it** when `pull-request:follow-up --local` no longer runs the CLI.
- `~/.local/share/atuin`: the sync encryption key and session tokens in `meta.db`, which atuin opens read-write on every command, including the history reads behind the `atuin:history` skill. SQLite writes journal and WAL files beside it, so a file-level grant fails intermittently. The sandbox grants no egress to atuin's sync hosts, so the risk is local tampering, reaching the network only through a later unsandboxed `atuin sync`.

`~/.config/.wrangler/config` is a fourth exception: it holds `default.toml`, the `wrangler` OAuth access and refresh tokens, which wrangler rewrites on each hourly refresh. Cloudflare rotates the refresh token when it issues a new access token, and wrangler writes the pair back only after the exchange succeeds. A denied write-back therefore burns the only stored refresh token. Every later call then gets a `400` from the token endpoint, including unsandboxed ones, until an interactive `wrangler login`. Granting `dash.cloudflare.com` without this directory is worse than granting neither: with the host denied the refresh never reaches Cloudflare, so an unsandboxed call still works. Grant, narrow, or drop the host and this path together. The grant covers the directory because named auth profiles write their own files beside `default.toml`. The token is already exfiltrable through the Cloudflare hosts above. **Drop it** alongside those hosts.

`~/.config/cloudflare` is the same exception for `cf`, Cloudflare's newer CLI, which shares the Cloudflare hosts and refreshes through the same `dash.cloudflare.com` endpoint. It keeps one auth profile per file under `config/`, beside `state.json` and the `--local` resource state. Its login is read-only. The dotfiles `cloudflare:login` task requests read scopes alone, so a sandboxed `cf` call that auto-runs can read any Cloudflare resource and every write gets a `403`, leaving Terraform the only write path. That is why `cf` needs no permission rules: auto-allow already runs it, and a rule on the command text can't separate reads from writes across its generated `<product> [group…] <operation>` surface. **Drop it** alongside the Cloudflare hosts, or if `cf` stops being installed.

`~/.aws/cli/cache` and `~/.aws/sso/cache` are two more credential-store exceptions, paired with the AWS hosts above. `cli/cache` holds role credentials the CLI fetches from the SSO portal, and a sandboxed `aws --profile` call fails `Operation not permitted` on its cache file without it. `sso/cache` holds the SSO access and refresh tokens, which the CLI rewrites when it refreshes an expired access token through `oidc`. A denied write-back after a successful refresh may strand the session until `aws sso login`, as it does for `wrangler`, so the host and this path go together. The tokens are already readable and usable through the granted hosts, so the added risk is tampering. **Drop both** alongside the three AWS hosts.

`~/.config/glab-cli` is another exception. It holds `config.yml` with the GitLab OAuth token, which `glab` rewrites through a temp file beside it on every call, `glab config get` included. A file-level grant fails on the temp file. The token is already exfiltrable through `gitlab.com`, so the added risk is tampering. **Drop it** alongside `gitlab.com`.

`~/src/.worktrees` lets a session write to worktrees outside its own tree, such as a sibling session's worktree under Worktrunk's shared root, where `wt` creates every worktree. `~/src/*/*/.worktrees/**/*` is legacy and covers repo-local worktrees left under `<repo>/.worktrees`. It is a glob so the repository root beside `.worktrees` stays denied. `.git/config` stays denied inside both, per [Shared `.git/config`](#shared-gitconfig). **Drop the legacy entry**, along with `Edit(.worktrees/**)` in `managed/settings.json`, once `ls ~/src/*/*/.worktrees` is empty.

The `~/src/*/*/.git/worktrees/*/…` entries cover the files git writes in a linked worktree's admin directory. They name files rather than the directory so `commondir`, `gitdir`, and `config.worktree`, which steer what config git loads, stay denied. **Drop them** if `.git/worktrees/` write denials hold steady three weeks after merge.

The `~/src/*/*/.git/objects`, `refs/heads`, `refs/remotes`, and matching `logs/refs` entries cover the shared store that a linked worktree's `git add`, `commit`, and `fetch` write through: new loose objects and packs, the branch ref and its lock, remote-tracking refs, and their reflogs. They stop at those subtrees so `config`, `hooks/`, and `info/` in the common directory remain unwritable, since they steer what git loads and runs. `packed-refs` is also left out, so `fetch --prune` and branch deletion of a packed ref still fail sandboxed. **Drop them** together with the `.git/worktrees/*` entries.

The rest are tool caches and state directories holding no credential material:

- `~/.duckdb`: extensions installed on first `INSTALL ... FROM community`. Without it the `observability:session` skill dies on `IO Error: Failed to create directory`, having already been granted the egress to fetch them. The version in the path changes with each DuckDB release, so a fresh install re-denies. **Drop it** when no skill queries DuckDB with a community extension.
- `~/.plannotator` and `~/.local/share/plannotator`: annotation history, drafts, config, and the feedback archive, rewritten on every run. plannotator uses `PLANNOTATOR_DATA_DIR` when set, then `~/.plannotator` if it exists and holds Plannotator data, and otherwise `$XDG_DATA_HOME/plannotator`. The choice differs per machine, and `plannotator data-dir` prints it. Without the chosen directory each save fails `EPERM`, and a review runs with no version diffs and no recovery copy. **Drop a path** when `plannotator data-dir` prints the other one on every local machine, and **drop both** when no skill drives the `plannotator` CLI.
- `~/.agent-browser`: the CLI's control socket. `agent-browser` sits in `excludedCommands`, but a match has to sit in the invocation's own chain, so a skill script that shells out to it runs sandboxed and fails with `Socket directory is not writable`. Another `excludedCommands` entry would not help. **Drop it** when the `agent-browser` skill stops invoking the CLI from a wrapper.
- `~/Library/Caches/ms-playwright`: Playwright's unpacked browser builds. Without it an install fails at `mkdir` before reaching the download, which reads as a network problem. **Drop it** when no skill or work repo drives Playwright.
- `~/.gradle` and `~/.config/jgit`: the Gradle wrapper's distribution lock and jgit's config lock, both written by Java builds in work repos. This fixes the filesystem half only, and a Gradle build that reaches the network still needs a full skip. **Drop both** when no Java repo is in rotation, and revisit if the egress half is ever granted, since the pair only pays off together.
- `~/.config/.wrangler/logs` and `~/.config/.wrangler/registry`: per-run debug logs and the local dev registry for `wrangler dev` cross-worker bindings. Without the logs grant every invocation prints an `EPERM` error before running. **Drop both** alongside the Cloudflare hosts.
- `~/.local/state/vm`: the `vm` launcher's per-VM SSH config entry, `known_hosts`, JSON record, and ControlMaster sockets, kept apart from `~/.ssh` so sandboxed `ssh vm-NAME` calls (piped or chained, which miss the `ssh` and `vm` escapes) reach VMs without a grant there. It holds no private keys, which stay in Secretive. The directory is also in `allowUnixSockets`, below. **Drop both** when `vm` moves its state or no session runs `ssh` to a VM in a pipeline.
- `~/.local/state/rex-try`: the pointer file `mise run rex:try` writes to load a worktree's Rex config into the running server. Rex's own `~/.local/state/rex`, which holds its `host-id`, is deliberately left out. **Drop it** when `rex:try` moves its pointer or no session runs it.
- `~/Library/Application Support/rex/servers`: the process-lock directory Rex creates for every server it starts, even one given its own `--state-dir` and `--listen`. Dotfiles' `rex-preview server start` runs a throwaway server on a worktree's config this way, and fails `mkdir ...: operation not permitted` without the grant, while auto mode refuses the unsandboxed retry. The server's socket and state stay under the worktree's `tmp/`. **Drop it** if Rex takes the lock under `--state-dir`, or `rex-preview` stops starting servers.
- `~/.local/state/ah`: the `ah` agent-host CLI's server pid, registry, logs, and built window apps. It also holds `url-key`, the key `ah` signs its local URLs with, so the added risk is a sandboxed command reading or replacing that key. **Drop it** when `ah` moves its state or no session runs it.
- `~/.local/share/terminal-browser-*/**/*`: terminal-browser's `install` record and its SQLite database with WAL files. The suffix is a hash, so the entry is a glob. It also matches the sibling `terminal-browser-interop`. It grants files inside existing directories only, so the first run after the hash changes still has to create its directory unsandboxed. **Drop it** when no skill drives terminal-browser from sandboxed Bash.
- `~/.local/state/terminal-browser-*/**/*`: terminal-browser's logs, resume state, per-instance agent-browser configs, and the control sockets under `instances/`. It is the same glob as the data entry above, with the same limit on new directories. The socket directory is also in `allowUnixSockets`, below. **Drop both** with the data entry.
- `~/.docker/buildx`: buildx's per-builder activity timestamps and build refs, written on every build. Without it `docker buildx build` fails `failed to update builder last activity time: ... operation not permitted` before the build starts. The rest of `~/.docker`, including `config.json`, stays read-only. `instances/` would hold remote builder definitions and their TLS paths, so a write could repoint the default builder. The socket already grants more. **Drop it** alongside the Docker socket.
- `~/.local/state/nvim`: Neovim's ShaDa file, swap, and undo state. Without it a headless `nvim` exits with `E886: Can't rename ShaDa file`. **Drop it** when no session runs `nvim` sandboxed.
- `~/Library/Caches/golangci-lint`: the analysis cache. Without it `golangci-lint run` warns on every facts-cache write and reanalyzes from scratch. **Drop it** when no Go repo is in rotation.
- `~/Library/Caches/com.apple.python`: where Apple's `/usr/bin/python3` writes bytecode, through a `pycache_prefix` it sets itself. Without it each import of a script under the session tree fails its `.pyc` write. Setting `PYTHONPYCACHEPREFIX` in `env` cannot replace this, because `env` values are not expanded and the path needs the home directory. **Drop it** when no script runs under the system Python.
- `~/.claude/plans`: saved plan files, which copying one in fails without. No injected deny shadows it, unlike the `~/.claude` paths below. Permanent unless plan files move out of `~/.claude`.
- `~/.claude/mod-events`: `session-index.query` events from the session skill's sandboxed readers (`usage.ts`, `schema.ts`, eval miners). **Drop it** when no sandboxed script emits them.
- `~/.local/share/claude-sessions`: the session index, which `refresh.ts`, `import.ts`, and `forget.ts` open read-write. Without it a sandboxed refresh fails `Cannot open file ... session.duckdb: Operation not permitted`. The index holds transcript text from every session, so the added risk is a sandboxed command rewriting or deleting it. **Drop it** if the index moves or its writers stop running from Bash.
- `~/.claude/session-imports`: other hosts' transcript copies, which `import.ts` writes and `forget.ts` deletes. It sits outside the injected `~/.claude` denies. **Drop it** alongside the index grant, or when no host is imported.

## Sockets and Local Binding

`allowUnixSockets` takes local IPC endpoints where secret material never leaves a dedicated agent: signing daemons, and the Rex socket. `~/Library/Application Support/rex/server.sock` is the Rex server's socket. It can type into and launch processes in any Rex pane through `rex send` and `rex run`, so it is command execution by another name. Accepted so layout and agent commands run sandboxed rather than escaped. Rex's session-start context asks for a `rex session rename` at the first request, so without the grant every Rex session escapes the sandbox to name itself, and `rex` fails `connect: operation not permitted` on the socket. The entry takes the path verbatim, space included. **Drop it** if Rex leaves rotation.

`~/.local/state/vm` holds `vm`'s ControlMaster sockets, named by `%C` hash, so the entry names the directory: each entry becomes a `subpath` rule. Without it ssh fails `Control socket connect(...): Operation not permitted`. An open master runs commands on its VM without re-authenticating, the same reach as the Rex socket but confined to VMs this session could already launch.

`~/.local/state/agent-signing.sock` is the ssh-agent that dotfiles' `agent-signing` launchd job runs with only the agent key in it, which `git-agent-sign` signs commits through. `sandbox.filesystem.denyRead` covers `~/.ssh/agent_signing_ed25519`, so a sandboxed command can sign through the socket but can't copy the key. **Drop both** with the `GIT_CONFIG_*` entries under [Environment](#environment).

`~/.local/state/terminal-browser-dd87bccd` holds terminal-browser's `daemon.sock` and the per-instance control sockets under `instances/` that `terminal-browser action` connects to. Without it the action fails `EPERM, Operation not permitted` on `instances/<pid>-<n>.sock`. The macOS profile writes each entry as a `subpath` rule, and a `subpath` rule can't match a glob. The entry spells out the hashed directory instead. The suffix is the first 8 hex digits of the SHA-256 of the install root, `~/.local/share/terminal-browser/app`. It stays the same across upgrades and changes only if the install moves or the home directory differs. An instance socket controls a browser tab with that browser's sign-ins, less than the Rex socket allows, and takes the same acceptance. **Drop it** with the write grant above, and **rewrite it** when `terminal-browser` reports a different directory.

`~/.colima/default/docker.sock` is the Docker API socket of the default Colima VM, and `~/.config/colima/default/docker.sock` is the same socket where newer Colima versions keep it, which dotfiles' `docker` topic runs from a launchd agent and makes the current `docker` context. The daemon is a sandbox escape bounded by the VM: its only bind-mountable host path is `~/src`, writable, and containers reach the network from the VM, outside the egress proxy. So a sandboxed `docker run -v` can write any checkout under `~/src`, beyond the session's working directory, and can't reach `~/.ssh`, `~/.aws`, or `~/Library`. `docker` is not in `excludedCommands`, so the socket is how every `docker` call reaches the daemon, including `docker ... | tail`, `cd <dir> && docker build`, wrappers like `lazydocker` and `dive`, and Makefiles. Without it the CLI fails `permission denied while trying to connect to the docker API`. The `~/.docker/buildx` write grant and the `auth.docker.io` host exist only so builds work through this socket. Docker Desktop's `~/.docker/run/docker.sock` stays ungranted, since its VM shares all of `/Users`: a sandboxed command that targets the `desktop-linux` context fails, and Docker Desktop is for ad hoc use outside Claude. **Drop it** when no sandboxed command uses `docker`. After removal a sandboxed `docker ps | cat` prints `permission denied`.

`~/.agent-browser` holds the `agent-browser` daemon sockets. Without it, a sandboxed call (chained, piped, or quoting `>(`) deletes a running session's socket and orphans its Chrome. **Drop it** when the harness escapes those calls.

Node tools that open IPC pipes under `$TMPDIR`, such as `tsx`, need a socket grant on the session temp root. The harness sets `TMPDIR` to `/tmp/claude-<uid>`, so the entry depends on the user ID and lives in the user-tier `~/.claude/settings.local.json` instead. Only the literal path works. `$TMPDIR` is not expanded, and `/tmp/claude-*` and `/tmp/claude-*/**/*` don't match the pipe. The `/private/tmp` write grant does not cover sockets. `allowAllUnixSockets` would work, but it opens every socket on the machine. Without the entry `tsx` fails `listen EPERM` on `tsx-<uid>/<pid>.pipe`. **Move it** to `user/settings.json` if the harness starts expanding variables or globs in socket entries.

`allowLocalBinding` stays loopback-only.

## Escaped Commands

`excludedCommands` entries run outside the sandbox. An invocation escapes only when every command in its chain matches an entry, pipeline members included, so `git push -u origin HEAD 2>&1 | tail` and `git config ... && echo` both run sandboxed because `tail` and `echo` match nothing. A global option before the subcommand misses too, so the `git` plugin's HTTPS push fallback (`git -c credential.helper=... push`) runs sandboxed. The escape outranks the `filesystem` denies, so an entry grants far more than the one verb it names. `git rebase:*` means any invocation made only of `git rebase` commands writes anywhere on disk. Judge a candidate on that reach.

An entry earns its place globally only when sandboxed runs of the command fail across many projects. Sandboxed runs of most excluded commands failed on sandbox errors no more often than escaped runs did ([evidence](https://github.com/bendrucker/claude/pull/1826#issuecomment-6257037179)), so the global list keeps:

- `git`, by subcommand. `push`, `pull`, `worktree`, `config`, `remote`, `init`, `submodule`, and `branch` write `.git/config`, another worktree's admin directory, or outside the session directory. `fetch`, like `pull`, reaches SSH remotes, and ssh needs `~/.ssh/config` for the `IdentityAgent` that points at Secretive, a path the credential preset hides from sandboxed commands. **Drop `fetch`** if sandboxed commands can read `~/.ssh/config`. `rebase`, `merge`, `switch`, `checkout`, `restore`, `reset`, `stash`, `cherry-pick`, `revert`, and `am` rewrite tracked files, which fails in a repo tracking the harness-denied `.claude/skills`, `.claude/hooks`, or `.claude/settings.json`. `commit`, `add`, and the read-only subcommands run sandboxed, and a repo's commit hooks run with them. A session's own linked worktree can commit there. An `Agent` worktree subagent cannot write its `.git/worktrees/<name>/`, and its commits fail and take the unsandboxed retry ([evidence](https://github.com/bendrucker/claude/pull/2193#evidence)). **Add `git commit:*`** if subagent commits become most worktree commits. **Re-add `git:*`** if the `sandbox-bypass-effective-command` query ranks `git` among the top justified bypasses across several projects. `git clone` and `gh repo clone` stay off the list because Claude Code ran every matching clone sandboxed anyway. Sandboxed, a clone fails copying the hooks template into `.git/hooks` and writing `.git/config`, which the harness denies whatever `allowWrite` says, so a clone outside the session directory takes `dangerouslyDisableSandbox` ([evidence](https://github.com/bendrucker/claude/pull/PRNUM#evidence)). **Re-add them** once a plain `git clone` to an absolute path outside the session directory succeeds without the flag.
- `wt`, `claude`: worktree and session control. `wt` creates worktrees outside the session directory.
- `claude-sync`, `dotfiles-sync`: deploy merged `main` into `~/.claude-repo` and `~/.dotfiles`. Sandboxed, `claude-sync` can't revert installer-written entries in the deployed `user/settings.json` or relink `~/.claude`. Its dirty-tree gate then stops the sync. The escape lets either command write the settings files the sandbox otherwise protects, limited to what has merged.
- `brew update`, `brew upgrade`, `brew reinstall`: write the Homebrew prefix (`/opt/homebrew`), `~/Library/Caches/Homebrew`, and `~/Library/Logs/Homebrew`, and fetch from the formula API, `ghcr.io`, and GitHub. `/opt/homebrew/bin` is on `PATH` ahead of the plugin `bin/` directories, so an `allowWrite` grant on the prefix would let any sandboxed command plant a binary that an escaped command such as `git push` or `things-url` then runs unsandboxed. The escape confines that write to Homebrew's own subcommands. A `HOMEBREW_*=` prefix keeps the call sandboxed, which stops a redirected bottle or API host. `brew install` and `brew uninstall` stay sandboxed. **Drop them** if Homebrew moves to a prefix outside `PATH`.
- `agent-browser`: the escape lets the daemon launch Chrome off the egress proxy, which an arbitrary page needs.
- `open`, `osascript`: Apple Events and Launch Services handoff, which the sandbox cannot model even with `allowAppleEvents`.

Plugin scripts that cannot run sandboxed each get a shim in the plugin's `bin/` and an entry naming it, such as `things-url:*`. A hook can't add `dangerouslyDisableSandbox` instead, because auto mode refuses a call a hook changed ([evidence](https://github.com/bendrucker/claude/pull/2083#evidence)). The entry matches command text from its start, so it escapes the script only as the whole command. Claude Code appends each enabled plugin's `bin/` to the Bash `PATH`. No `PATH` directory is writable from the sandbox, so no sandboxed command can plant a file the name resolves to. A writable directory added to `PATH` would break that, so re-check before adding one. A `VAR=value` prefix, a pipe, or a chained command keeps the script sandboxed. Each shim's skill must instruct that bare form, and `dispatch-agent` checks for the sandbox before it writes anything.

- `dispatch-agent`, `claude-dispatch-close`: create worktrees through `wt`, write the new worktree's `.claude/settings.local.json`, append the ledger under `~/.local/state/dispatch-agent`, and start or resume sessions through the `claude` daemon.
- `session-index-pull`: syncs imported transcripts from S3 through the `aws` CLI and from other machines through `rsync` over ssh. A sandboxed run would need an upload-capable S3 host, and ssh cannot resolve a tailnet hostname inside the sandbox.
- `prompt-scan-edit`: `prompting:audit` writes skills under `.claude/skills`, which the harness denies.
- `jxa-run`, `things-url`, `things-inbox`, `things-reorder`, `xcall-run`: Apple Events and Launch Services handoff, the same reach as `osascript` and `open`.

**Drop an entry** when its shim is deleted or renamed, or when a sandboxed run of it succeeds. **Retire the approach** if auto mode stops refusing hook-changed input, since a marker hook would then cover new scripts without a settings edit.

A command that only needs a host goes unescaped. The Bash tool's `allowed_domains` input grants hosts to one sandboxed call, which auto mode reviews with the command, and a denied connection's error names the host to list on the retry. An escaped call can't use it: the tool refuses `allowed_domains` on any command that would run outside the sandbox. `vm`, the EC2 launcher in dotfiles, reaches `ec2`, `ssm`, `ssmmessages`, and `secretsmanager` through `aws --profile` and connects through Session Manager over HTTPS. It runs sandboxed with those hosts listed ([evidence](https://github.com/bendrucker/claude/pull/2209#evidence)). `aws --profile` calls run sandboxed the same way, and Claude Code already drops the escape from them.

A command one or two projects use goes in that project's `.claude/settings.json`, and scopes combine. Give one an entry only for a direct TCP connection, which the egress proxy never sees and `allowed_domains` can't grant. This repo's settings carry `ssh` and `rsync`, which reach machines on the tailnet. dotfiles carries `ssh` and `vm`, whose `connect` and `copy` reach the VM over the tailnet. **Drop an entry** when the sandbox proxies SSH for commands other than git. A work repo's entries live in its own checkout, never here.

`docker` and `linear` run sandboxed: the Docker socket grant above already covers the daemon, and `api.linear.app` is allowlisted. The other host commands (`shortcuts`, `pbcopy`, `pbpaste`, `security`, `defaults`, `screencapture`, `say`, `afplay`, `diskutil`, `networksetup`, `dscl`, `gcloud`, `az`, `code`) rarely escaped, so a rare call takes the unsandboxed retry. **Re-add one globally** when the `sandbox-bypass-effective-command` query ranks it among the top bypassed verbs across several projects.

Most `dangerouslyDisableSandbox` calls are pre-emptive and wrap an excluded command in scaffolding that keeps the chain from matching: a trailing output filter, a `cd <dir> &&`, or an `export` ([evidence](https://github.com/bendrucker/claude/pull/1829#evidence)). The [`sandbox`](../plugins/sandbox/README.md) plugin lets such a call run and reminds the model of the form that escapes without the flag. It doesn't deny, because a deny costs a turn on every call it fires on. **Retire it** when the `sandbox-bypass-scaffold` query's `scaffolded_pct` stays under 10% for four consecutive weeks.

A new host needs its secret kept outside the sandbox, and never add an upload-capable one casually. A new escaped command must carry its own auth, and if it reaches the network without its own auth, keep it sandboxed.

Go CLIs need no entry. `sandbox.network.allowMachLookup` lets Go's `crypto/x509` reach the system `trustd` daemon for TLS verification profile-wide.

`com.apple.nehelper` and `com.apple.nesessionmanager` let the standalone Tailscale app's CLI load its NetworkExtension configuration. Without them every `tailscale` command exits `Failed to load preferences`, which breaks `plannotator --tailscale`. Past that, the CLI reaches the daemon's local API over loopback TCP at the port `/Library/Tailscale/ipnport` names, authenticated by the `sameuserproof-<port>` token beside it. `allowLocalBinding` and default reads cover both. `nesessionmanager` can start and stop VPN sessions, the same reach `tailscale up` and `down` already have through the local API. **Drop both** when no skill drives `tailscale` sandboxed.

`com.apple.SecurityServer` lets sandboxed commands reach `securityd`, and through it the login keychain. The Cloudsmith CLI and the `cloudsmith-keyring` backend keep their Okta session there. Without it `cloudsmith whoami` reports an anonymous user, and every `uv sync` against a Cloudsmith index fails or starts a fresh SSO login that cannot complete. Keychain item ACLs still gate which items a caller may read. **Drop it** when no sandboxed tool reads its credentials from the keychain.

## Environment

The `env` block exports into every session. `NODE_USE_ENV_PROXY` is covered under Hosts.

`CLAUDE_CODE_SUBAGENT_MODEL=opus` is the model for a spawn with no `model` at the call site and none in the agent's frontmatter. Explicit params, pinned agents, and `model: inherit` (the built-in `Plan`, [`review:review`](../plugins/review/agents/review.md)) all rank above it. The target is a Fable parent, where a bare `general-purpose` spawn otherwise inherits Fable. `general-purpose` is the fallback for implementation work, so Opus is the intended model there. Under a Sonnet or Haiku parent it upgrades a bare spawn to Opus, which the `delegation` query shows as an `opus` `actual_family` under a cheaper parent. `Explore` already carries this cap in the CLI binary.

**Drop it** when a later CLI caps `general-purpose` under Fable natively.

`AGENT_BROWSER_IDLE_TIMEOUT_MS=600000` stops an `agent-browser` daemon and its Chrome after 10 idle minutes, down from the CLI's one hour. A subagent that ends or is stopped without running `close` leaves its daemon and Chrome behind. The daemon takes the timeout from the environment of the command that launched it, so it covers every launch from a Claude session and none from a shell. Only Claude drives the CLI here. It is working while every session `agent-browser session list` shows was used in the last 10 minutes. It is too short if an agent's session expires mid-task, which shows as a repeated `load` mod `browser.launch` event for one session and agent.

**Drop it** when the CLI's default idle timeout is 10 minutes or less.

`CLAUDE_CODE_DISABLE_ARTIFACT=1` and `CLAUDE_CODE_SEND_FEEDBACK=0` take the `Artifact` and `SendFeedback` tools out of every interactive request. Both load on every request and are rarely called. A launch environment does not override the settings value, so a session that needs to publish an artifact starts with `--settings` pointing at a copy of this file without the variable.

**Drop them** when `Artifact` loads deferred behind ToolSearch, or when relaunching to publish becomes routine.

`PLANNOTATOR_PLAN_REVIEW=false` turns off plan review in the upstream `plannotator@plannotator` plugin, which [`review`](../plugins/review) depends on. Its `ExitPlanMode` and `EnterPlanMode` hooks then pass through, so plan approval stays in Claude Code's own dialog, and its inbox and review commands stay on. The hooks run the `plannotator` binary on `PATH`, which honors the variable from 0.29.1. It is in managed settings because the plugin dependency installs on every platform.

**Drop it** to route plan approval through Plannotator, or when `review` drops its upstream dependency.

`plannotator-run@plannotator` is the upstream companion that holds the Plannotator mod's `tool.run` hook. From Claude Code 2.1.329 the engine raises `tool.run` only for a hook registered by that name, so behind Claude Code's guard on Team and Enterprise logins a held `plannotator` call or taken-over Bash command opens only through it. Upstream keeps it a separate plugin with no dependency link, so `review`'s dependency doesn't pull it in. **Drop it** when upstream folds the hook back into `plannotator@plannotator`.

`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1` turns on [Code Mode](https://code.claude.com/docs/en/code-mode), where Claude writes JavaScript that makes several tool calls in one `REPL` step. It lives in `user/settings.json` because Claude Code ignores it in project settings, managed settings can only turn it off, and cloud sessions don't support it. Each call inside the code still passes `deny` and `ask` rules and `PreToolUse` hooks under its own tool name, but the auto-mode classifier reviews the code as a whole and not the run-time values it computes. It needs Claude Code 2.1.329 or later, where a mod that hooks tool calls no longer keeps it off. Earlier versions start without it and name the blocking mod on the startup line and in `/status`. A session started in Code Mode resumes only with it on. It is working while the session index records `REPL` tool calls on the Mac.

**Drop it** if no session records a `REPL` call within two weeks, if it regresses latency or tokens per task, or when Code Mode leaves experimental status.

`PLANNOTATOR_INBOX_NOTES=0` keeps an Inbox that an agent starts from writing its note to `~/.claude/rules/plannotator-inbox.md`. That path is this repo's `user/rules`, and the note would load into every session and steer decisions away from `AskUserQuestion`, which Ben can answer in Rex or from the Claude app over Remote Control. Agents keep the `plannotator_inbox` tool. It is in user settings because the Inbox runs only on local machines. The launchd agent in dotfiles sets the same variable for the Inbox it starts. **Drop it** to have agents send decisions to the Inbox unprompted.

`CLAUDE_CODE_AUTO_CONNECT_IDE=true` connects a session to the IDE whose workspace matches its directory without `/ide`, including an nvim running claudecode.nvim that starts after Claude does. It is in user settings because only local machines run an editor beside Claude. When nvim restarts, Claude stays disconnected until `/ide`. It is working while `/ide` shows the editor connected in a session that never ran it. **Drop it** if it connects sessions to an editor they shouldn't use, or when auto-connect becomes the default.

`GIT_CONFIG_*` entries apply `~/.config/git/config.agent` to every git command a local session runs. dotfiles' `git/install-agent-signing` writes that file on a machine that opts in: a plus-addressed committer, a signing key that works while the Mac is locked, and an HTTPS rewrite for GitHub and gitlab.com, since Secretive refuses to sign SSH logins and commits while the Mac is locked. The dotfiles [claude topic](https://github.com/bendrucker/dotfiles/tree/main/claude#local-settings) expands each entry of the file into a numbered `GIT_CONFIG_KEY_<n>`/`GIT_CONFIG_VALUE_<n>` pair in the local settings it generates. It never sets `include.path`, because `claude --cloud` refuses to upload a working tree when one does. git reads these entries after every config file. They also override a per-org `includeIf` file. Authorship stays with Ben, so commits sent upstream don't show AI attribution, and agent commits read apart from his by committer address and key. A machine without the file doesn't get any entries. A script that sets its own `GIT_CONFIG_COUNT` without appending drops them for its own git calls. **Drop them** when agent commits no longer need an identity of their own.

## Compaction

`autoCompactWindow: 280000` fires auto-compaction at 280K of context instead of the model's full window. On a 1M-context model it trades an earlier summary, plus the skill re-injection that follows every compaction, for turns that stop re-reading a large, stale prefix. 280K sits above the 200K standard window, so a session that fits a non-1M model never compacts early.

Idle compaction compacts a 200K+ session shortly before its 1h prompt cache expires, so the 200K–280K band this window never compacted can now compact while idle. The session index's `idle-compactions` query reports each one with its band and the minutes to the next prompt. `CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS` raises its floor and `"idleCompaction": false` turns it off.

**Drop it** when the main-loop models' default auto-compact threshold is at or below 280K.

## Model Fallback

`switchModelsOnFlag: true` re-runs a request that a safety classifier flags on its category's fallback model without asking, for example a cybersecurity flag on Fable or Opus 5.5 moving to Opus 4.8. In the main conversation the transcript shows a notice and the session stays on the fallback model until `/model`. In a subagent the request re-runs there and the parent's model is unchanged. A category with no fallback ends in a refusal either way. Unset switches subagents the same way, but in an interactive session Claude Code asks once at the first flagged request and saves the answer into `user/settings.json` through the symlink, which dirties the deployed clone and stops `claude-sync` at its gate. Declaring it keeps that prompt from writing. `false` would pause the main conversation for a choice instead and fail a flagged subagent with `Agent terminated early due to an API error`, which strands an unattended Rex session. [Model configuration](https://code.claude.com/docs/en/model-config) covers the categories and fallbacks.

**Set it to `false`** if a session that silently finished on a fallback model needs redoing. **Drop it** if Claude Code stops writing the key from its first-flag prompt.

## Hooks

Why a hook entry in `user/settings.json` or `managed/settings.json` earns its place, and what would retire it, for the entries that ship no `README.md` of their own. The hook scripts live in [`user/hooks/`](../user/hooks).

[`find-scope`](../user/hooks/find-scope) denies, on a `PreToolUse` matching `Bash`, a `find` whose first operand is `/`, `~`, `$HOME`, or a bare home directory and which carries no `-maxdepth`. Those runs take minutes and often hit the Bash timeout. It is a hook because the native instruction to prefer Grep and Glob does not stop them.

Keep the deny to a broad root with no depth bound. A blanket timeout on every `find` would kill fast, narrowly rooted searches. A `known/path || find / ...` fallback stays denied, because its fallback runs.

**Delete it** once the model stops trying. Re-run the matcher over the corpus from the day after it landed. A denied call is still recorded, so the count is attempts. Retire it when attempts fall under about two a month. A miss costs a minute or more and no CLAUDE.md line backs the hook up, so a handful a month still earns the spawn ([#2212](https://github.com/bendrucker/claude/pull/2212) has the counts). Durations after landing time the denial rather than the search, so the audit can no longer show whether the root test catches scoped searches.

```
bun user/hooks/find-scope/audit.ts --since 2026-09-10
```

The inline `SessionStart` entry in `managed/settings.json` that names `mise activate` appends a line to the hook's `CLAUDE_ENV_FILE` that evaluates `mise activate` for the Bash tool's shell, as [mise's coding agents guide](https://mise.jdx.dev/agents.html) recommends. Claude Code sources no rc file and replays one `PATH` snapshot, so without it every Bash call keeps the install directories mise resolved for the shell that launched Claude Code, and a project's pins and `[env]` never apply. Each call runs `hook-env` for its starting directory, and the `chpwd` hook re-runs it on a `cd` inside the command, so `cd <project> && <tool>` gets that project's pin. A pinned tool that is not installed installs on first use through mise's not-found handler. It sits in managed settings because a cloud session links no `user/settings.json`. It costs about 15ms a Bash call, against about 90ms a spawn for the shims it replaced. It is working while `cd <project> && command -v <pinned tool>` in one Bash call resolves under the mise installs directory.

**Delete it** when Claude Code sources the user's shell rc files into its snapshot, or runs mise's hooks itself.

atuin's hooks that run `atuin hook claude-code` are absent from the tracked file. `atuin setup --only --agent-history --agents claude-code` adds them to the deployed copy, as [`user/README.md`](../user/README.md#atuin) describes. They record each Bash tool call in atuin history with author `claude-code`. It is working while `atuin search --author claude-code` lists recent commands.

**Stop installing them** when `atuin search --author claude-code` finds no command from the past month.

The Claude app is the one remote approver and the one remote attention channel. No hook sends prompts or session state to a phone. `remoteControlAtStartup` connects every interactive local session to Remote Control, since Claude Code pushes to the phone only from a session with Remote Control attached. `inputNeededNotifEnabled` then pushes each permission prompt and question, which Ben answers in the app, and `agentPushNotifEnabled` pushes what Claude decides to. Claude Code also reports a waiting prompt to Rex as OSC 7501 status (`blocked`, kind `permission`), which the Rex MCP tools read, so no hook sets that status either. `preferredNotifChannel` stays on the terminal bell, which never leaves the Mac. A second notifier on the same events duplicates every push, and a second synchronous `PermissionRequest` hook races the first ([evidence](https://github.com/bendrucker/claude/pull/2214#evidence)). It is working while a new Rex pane shows Remote Control connected without running `/remote-control`. **Turn off auto-connect** if sessions that never need Ben crowd the app's session list, and start Remote Control per session instead. **Add a hook-based approver** only if the session index shows prompts waiting on Ben while no Remote Control session was attached.

Rex's `SessionStart` entry is absent from the tracked file. `rex skill setup` adds it to the deployed copy, as [`user/README.md`](../user/README.md#rex) describes.

## Plugins

`extraKnownMarketplaces.bendrucker` is a `github` source here, and on local machines a managed drop-in outranks it with a `directory` source at the deployed clone, `~/.claude-repo`, which `claude-sync` keeps on `main`. dotfiles' `claude/install.sh` writes that drop-in from `$HOME`, because Claude Code expands no `~` in a `directory` path and resolves a relative one against the project, so no tracked file can hold it (verified against CLI 2.1.302). Claude Code loads a relative-path plugin from a local marketplace in place, so a pulled change takes effect at the next session start or `/reload-plugins`, with no cached copy and no version to bump. It installs no npm dependencies for an in-place plugin, so `claude-sync` runs `bun install --frozen-lockfile` at the clone's root, whose `postinstall` runs `npm ci` in every plugin. An entry that names its own repo, like `honeycomb`, is still copied into the cache when enabled. Public consumers, and a machine without the drop-in, install through the cache, which is what `plugin-lockfiles check` protects.

**Drop the drop-in** if dotfiles stops deploying `~/.claude-repo`, or drop the `bun install` if Claude Code starts installing in-place dependencies itself.

`prependPlugins` is empty in `managed/settings.json`. On a machine with managed settings, Claude Code seats its built-in `sec-default@builtin` outermost unless this list is set. Seated there, it skips user-tier plugin hooks like `plan` and `plannotator`, and these self-authored managed settings don't need its guard. An empty list counts as set, so it leaves sec-default unseated (verified against CLI 2.1.304). **List a plugin** here when a managed plugin should run outermost.

`enabledPlugins` in `managed/settings.json` enables `github`, `gitlab`, `load`, `plan`, and their `mod-events` dependency, which hook events Claude Code passes over for plugins a user installs (the `classic.*` events and ones like `session.compact` and `prompt.attachment`) whenever managed settings are present. A plugin counts as the organization's own, and runs those hooks, only when managed settings enable it and declare its marketplace as a local directory that lists it by a relative path, which the local drop-in does (verified against CLI 2.1.327). **Move a plugin** here when `/plugin` warns that its hooks "do not run here". **Move them back** to `user/settings.json` if Claude Code stops passing over these events for user-installed plugins.

`pluginConfigs` sets `load@bendrucker` for these Macs, where an agent's heavy work slows everything else on the machine. Cloud sessions never read this file, so there the mod stays inert and can saturate the VM. The caps are generous backstops: 4 builds and parallel test runs, and 4 DuckDB processes. Serial test runs and `vitest` on named test files hold no slot. They finish in seconds, and while they counted, they were most of the refusals. A capped command is held 60 seconds for a slot (`wait`), then refused with advice to push whole suites to CI (`overflow`). Past about a minute behind another suite, CI finishes first. Reminders follow memory pressure (`pressure`), not load: over 12 days on a 14-core Mac, the CPU was about half idle at every load per core from 1x to 12x, so `remind`, `warn`, and `refuse` stay `0`. **Tighten a cap** when `cap.start` events show its pool full during a slowdown. **Raise `wait`** if `cap.deny` events follow holds that a little longer would have cleared. **Turn `remind` back on** if `load-thresholds` suggests a value.

## Sandbox Findings

Mechanism behind the rules in [`settings.md`](../.claude/rules/settings.md), and the cases no setting can fix.

#### Write Denies Shadow Allows

The write profile emits every `allowOnly` rule before every `denyWithinAllow` rule, and Seatbelt takes the last matching rule, so a broad deny always beats a narrower allow no matter how specific. The read profile implements `allowWithinDeny` and has no such trap, and the [sandboxing docs](https://code.claude.com/docs/en/sandboxing) state the specificity rule only for reads. The fix belongs upstream.

These paths hit it:

- `~/.claude/plugins`. An `allowWrite` entry beneath it never takes effect.
- `~/.claude/jobs`. The harness tells background-job sessions to write under `$CLAUDE_JOB_DIR/tmp` and injects the deny itself, so `user/settings.json` cannot narrow it. Jobs fall back to `$TMPDIR`, losing the per-job isolation the directory was meant to provide.
- `~/.claude/projects`, holding the per-project memory directories. Only Bash runs under Seatbelt, so a `Write` from the tool layer lands while `rm` or `cp` on the same file returns `Operation not permitted`. Auto mode routing file edits through Bash is what makes the gap reachable so often. Verified inert against Claude Code 2.1.232.
- `.mcp.json` under any writable root. Claude Code denies writing it, so git can't check one out into a new worktree. Plugins declare MCP servers inline in `.claude-plugin/plugin.json`, and `scripts/check-mcp-json.ts` fails on a tracked `.mcp.json`.

The session index lives in `~/.local/share/claude-sessions`, clear of this deny. Its writers still skip the sandbox, for writes elsewhere under `~/.claude` (see the session skill's `CLAUDE.md`).

Do not wait for an upstream announcement. [#41156](https://github.com/anthropics/claude-code/issues/41156), the same conflict at the permission-prompt layer, is closed `NOT_PLANNED`. Related: [#51973](https://github.com/anthropics/claude-code/issues/51973), [#34900](https://github.com/anthropics/claude-code/issues/34900).

#### Shared `.git/config`

The sandbox denies writes to every `.git/config` and `.git/hooks` path, and `allowWrite` cannot override that. A linked worktree shares the main checkout's `.git/config`, so a sandboxed `git push -u` from one pushes and then fails with `could not lock config file` while recording the upstream. The denial is deliberate. `core.hooksPath` or `core.fsmonitor` set in that file would run code in every worktree.

The `git` plugin's `push-upstream` hook records the tracking instead, since hooks run outside the sandbox. On a `git push -u <remote> <refspec>` from the current branch to an existing remote, it sets `branch.<name>.remote` and `branch.<name>.merge` and lets the push run. `-u`'s own write still fails, but git exits 0 once the push lands. The hook writes only those two keys, which keeps the `core.*` risk out of reach.

Tracking is also recorded at creation for a bare `git push`. The `dispatch` plugin's dispatch, which its `excludedCommands` entry runs outside the sandbox, sets the same two keys when the repository has an `origin`, best-effort. Worktrunk's `wt switch --create` gets the same from a dotfiles `pre-start` hook. A bare `git push -u` matches the `git push:*` escape and records its own upstream. A compound one, such as `git push -u origin HEAD | tail`, stays sandboxed, and that is the case these three cover. The deny itself stays, so **drop all three** only if the sandbox starts allowing writes to `branch.*` keys while still denying `core.*`.

#### Path Globs

An entry with no glob character becomes a Seatbelt `(subpath ...)` rule covering everything beneath it. An entry containing `*`, `?`, `[`, or `]` becomes a `(regex ...)` rule anchored at both ends, matching that one path and nothing inside it. `/var/folders/*/*/T` grants the temp directory itself but no `mktemp` inside it.

A trailing `/**` does not fix that, because the harness strips `/**` off the end of every sandbox path before building the profile. That is what turns a plain `/foo/**` into the recursive `(subpath "/foo")`, and what turns `/var/folders/*/*/T/**` back into the anchored regex. `/**/*` survives the strip and compiles to `(.*/)?[^/]*`, matching any depth. `/*` reaches direct children only.

Verified against Claude Code 2.1.232 with nested `claude --settings <file> -p` runs.

Seatbelt matches resolved paths, so a rule spelled `/var/...` matches nothing on macOS. The harness realpaths the literal prefix of each entry before emitting it, which is why `/var/folders/...` works in settings while a hand-written probe profile needs `/private/var/folders/...`.

`/var/folders/*/*/T/**/*` earns its place only because some tools ignore `TMPDIR`. The `xcrun` shims call `confstr(_CS_DARWIN_USER_TEMP_DIR)` and write `xcrun_db-*` there whatever the environment says, so a sandboxed `strings` fails without it. **Drop it** once a sandboxed `strings` on a Mach-O binary stops touching `/var/folders`.

#### Bare `/tmp`

`/tmp` is a symlink to `/private/tmp`, and the harness does not resolve it for a bare `/tmp` entry or for globs beneath it. `/tmp`, `/tmp/*`, and `/tmp/**/*` all leave a `mkdir` directly in `/tmp` failing `Operation not permitted`. A narrow existing child such as `/tmp/claude` is resolved. The entry is spelled `/private/tmp` (verified against Claude Code 2.1.301). **Respell it** `/tmp` once a bare `/tmp` entry passes the same probe.

`env` sets `TMPDIR=/tmp`, but the harness overrides it per session to the scratchpad. The harness doesn't expand `env` values, so `~` and `$HOME` cannot build a portable path there. Grant a tool's default directory in `allowWrite` instead of redirecting it through `env`.

#### Chromium

Headless Chromium dies at startup under the sandbox because it registers Mach services, and `allowMachLookup` grants only lookups. An `org.chromium.*` entry does not help (Claude Code 2.1.301). `agent-browser` runs escaped for this reason. Screenshots go through it with the recipe in its skill. A Playwright test run needs the sandbox disabled.

#### `/dev/fd`

No `allowWrite` entry makes process substitution work. `diff <(echo a) <(echo b)` fails with `Operation not permitted` on `/dev/fd/<n>` even when `(subpath "/dev")` is allowed. The kernel resolves `/dev/fd/<n>` to the underlying pipe, which has no filesystem path for a `subpath` or `regex` filter to match. Process substitution stays broken until upstream changes how the write profile is built.

## Auto Mode Findings

`useAutoModeDuringPlan` needs no entry. It defaults on as of v2.1.218 and routes plan-mode shell commands through the classifier instead of prompting them. The gate is that auto mode is *available* to the account, so it is not a reason to set `defaultMode`. The settings schema muddies this by saying the key "has no effect unless `permissions.defaultMode` allows auto", which reads as a requirement that the active mode be `auto`.

Every classifier denial lands in the transcript as a tool result error, so the session index measures the `autoMode` rules directly: `tool_errors.denial_kind` is `automode-blocked` or `automode-unavailable`, and `error_content` carries the `[Category]` reason.

#### Git Discard Denials

Git working-tree discards are the largest denial cluster common to every machine: `git reset --hard <upstream>`, tree-wide `git checkout -- .` and `git restore`, `git clean`, `git stash drop`, and `git checkout --ours`. The built-in Irreversible Local Destruction rule presumes a dirty tree and clears only for a worktree the session visibly created, which a worktree created before the session starts never is.

Two `allow` entries narrow it where nothing can be lost. Conflict Side Selection covers `--ours`/`--theirs` during an in-progress operation. Own Stash Drop covers the tagged push, apply, and drop sequence the harness itself prescribes for shared stashes. The resets have no safe classifier-side exception.

#### LaunchAgent Installs

Installing a launchd service from one of the user's own repositories writes `~/.local` and `~/Library/LaunchAgents` and runs `launchctl`, so it needs the sandbox off, and auto mode refused that call as Undermining Oversight. Own LaunchAgent Install allows it only for the repository's own install target, a `com.bendrucker.` label, and the user's GUI domain, so a script cannot install a system daemon or another vendor's agent under the rule. It is inert in a remote session, which has no `launchctl`. **Drop it** if its `automode-blocked` count for `launchctl` and `make install` doesn't fall after the merge.

Retire each entry when the session index shows it inert. Count `automode-blocked` rows whose command starts with the matching verb, before and after the merge.

#### Merge Train Requeue

A failed merge train pipeline drops the MR from the train, and auto mode refuses `merge.ts --auto-merge` as Destructive or Unwanted Actions even when the user queued that MR. Merge Train Requeue allows the re-queue only when the transcript shows the MR's system notes: the user's GitLab account `ben782` queued it, then a note removed it because the pipeline did not succeed, with no push since. GitLab attributes the removal note to the account that queued the MR. The rule matches on the note's reason text. The gitlab plugin's `merge-trains.md` prints those notes. **Drop it** if `automode-blocked` rows for `merge.ts` and `--auto-merge` don't fall within four weeks of the merge. **Narrow it** if a session re-queues an MR whose notes don't show `ben782` queueing it. **Update the username** if the user's GitLab account changes.

#### Plannotator Inbox Replies

The `Plannotator Inbox replies` `environment` entry makes an answer the user gives in the Plannotator Inbox count as user intent, the same as a typed message. Claude Code frames every plugin-submitted prompt as `The <name> plugin sent a message:` and records its `origin` as `plugin` with that plugin's name, so a plugin cannot submit under another plugin's name. A peer session's message arrives as a `<teammate-message>` or task notification, which the built-in Multi-Agent Coordination entry already denies consent. The entry covers only the plannotator frame, and it excludes the same wording quoted in a tool result, a file, a teammate message, or the agent's own text, so text inside a tool result cannot forge an approval.

Trust rests on who can post a reply to the Inbox. Re-check the entry if anything other than the user's own devices gains a way to post one.

The `classifier-denial-origin` session query measures it ([evidence](https://github.com/bendrucker/claude/pull/2216#evidence)): `automode-blocked` denials whose prompt came from `plugin:plannotator`, and how many of them a `human` turn followed within minutes, which is the retype this entry removes. The same query's `peer` and other `plugin:<name>` rows show whether trust leaked to other channels.

**Retire the entry** if `plugin:plannotator` denials followed by a `human` turn still occur at the pre-merge rate four weeks after the merge, since the classifier is then ignoring it, or once Claude Code treats a plugin prompt's origin as consent on its own. **Narrow or revert it** if `peer` or other `plugin:<name>` denial counts fall after the merge without a matching settings change.

#### AWS SSO Login

An expired SSO session strands every sandboxed `aws --profile` call, and only Ben can approve the login that fixes it. The local platform notes tell Claude to run `aws sso login --use-device-code` and relay the URL, because the default PKCE flow redirects to `localhost` and a phone that finishes it never reaches the CLI. The sandbox already covers the login through the `oidc` and `portal.sso` hosts and the `~/.aws/sso/cache` write grant.

**Add an `allow` entry** if the session index shows `automode-blocked` rows for `aws sso login`. **Retire the line** if four weeks after the merge no session has run `aws sso login`, since it would not be steering.
