---
paths:
  - "plugins/**"
---

# Plugin Architecture

Creating or renaming a plugin directory requires adding or updating its entry in `.claude-plugin/marketplace.json`, verified by `bun scripts/check-marketplace.ts`.

Load the `plugin:skill` skill when creating or modifying skills.

Prefer skills over agents for anything that should be directly invocable.

## Audience

`writing` owns prose a person reads. `prompting` owns documents a model executes. Place a skill in exactly one of them.

The two share a plain-language core: active voice, no contrast frames, no hedging. They diverge on figurative language, which human prose uses and a model-executed document replaces with the literal fact, and on the mechanics only `prompting` has to state: placement against a context budget, pointer wording, completion criteria. A skill that serves both audiences drifts toward the human one and stops enforcing the mechanics.

## Naming

Commands, agents, and skills auto-namespace with `plugin-name:`, so `ci-monitor.md` in `gitlab` becomes `gitlab:ci-monitor`. An explicit prefix in frontmatter is optional. Anti-stuttering applies after the colon: `gitlab:gitlab-ci` is wrong, `gitlab:ci` is right. A plugin's primary skill may exactly match the plugin name (`writing:writing`, `rex:rex`); the form to avoid is the redundant suffix (`writing:writing-analyze`). Run `bun run skill-lint` to catch namespace mismatches and stuttering.

## MCP Tool Naming

MCP tools use one of three naming patterns, depending on connection type:

| Pattern | Format | Example |
|---------|--------|---------|
| Local | `mcp__<server>__<tool>` | `mcp__linear__create_issue` |
| Plugin | `mcp__plugin_<pluginName>_<server>__<tool>` | `mcp__plugin_linear_linear__create_issue` |
| Claude AI | `mcp__claude_ai_<DisplayName>__<tool>` | `mcp__claude_ai_Linear__save_issue` |

Claude AI display names and tool names are not derivable from the local ones. `linear` displays as `Linear` and uses `save_issue` where local uses `create_issue`/`update_issue`.

Hook matchers must include all three patterns for matched tools, validated by `bun scripts/check-mcp-matchers.ts`. Skill `allowed-tools` needs the `mcp__claude_ai_<Name>` prefix.

## Plugin READMEs

A plugin `README.md` is an index, not documentation: a title with one-line description, a contents list (skills/hooks/agents/commands), and how to run tests if the plugin has them.

## Plugin Metadata

Plugin `settings.json` supports only `agent` and `subagentStatusLine`, and `subagentStatusLine` is deprecated in favor of an `AgentRow` mod. Don't create schema-only placeholder files. `plugin.json` supports an optional `"$schema": "https://json.schemastore.org/claude-code-plugin-manifest.json"` for editor autocomplete, and `displayName` for the UI.

Deleting a plugin's `commands/`, `agents/`, or `hooks/` directory requires removing the matching path key from `plugin.json` in the same change, or `claude plugin validate` fails CI on the dangling path.

## Integration Tests

When plugin code drives another program, such as a multiplexer, a TUI, an external CLI, or Claude Code itself, commit a test file that runs the real program, in the same change, in addition to any manual live run. A unit test over a stubbed CLI proves only what the stub was told. Drive the program the way a user would: start it in a scratch session or server the test owns, send input, and assert on the captured screen or the files it writes. Write the test even when it spends API tokens or needs this machine's apps. Keep such a test out of the default run (`*.integration.ts`, or `e2e-*.ts` for a `claude -p` run), and run it yourself before opening the PR. [`testing.md`](testing.md) covers the mechanics.

## Dependencies

A skill that loads a skill from another plugin creates a plugin dependency. Declare it in the `dependencies` array of the depending plugin's `plugin.json`. `dependencies` requires each listed plugin to be enabled and cannot express a choice between two providers, so declare one only in these cases:

- A skill is unusable without the target.
- A tool plugin layers Ben's conventions for one external tool over that tool's upstream plugin. Write the upstream as `<plugin>@<marketplace>` and add its marketplace to `allowCrossMarketplaceDependenciesOn` in `.claude-plugin/marketplace.json`. Put the marketplace in `extraKnownMarketplaces` in `user/settings.json`, pinned to a tag.
- A workflow plugin routes to the tool plugins for the reviewers, viewers, or CLIs it opens, as `review` depends on `hunk` and `plannotator@plannotator`. Write a plugin in this marketplace as its bare name.

Keep instructions specific to one tool in that tool's plugin, and keep the workflow plugin's skills to routing and the steps every tool shares.

When the upstream provides no instructions of its own, a tool plugin injects the text bundled with the installed binary through a `!` line. That text matches the installed version.

Plugin-specific code dependencies go in the plugin's own `plugins/<name>/package.json`. Plugins sit outside the root `workspaces`, so each installs into its own `node_modules` from its own lockfile, as a cached install does, and npm run inside one resolves against that plugin alone. The root `bun install` reaches them through its `postinstall`, which runs `bun run plugin-lockfiles install`. Plugin runtime code imports only from its own directory and the npm registry, because Claude Code caches each plugin alone and a `workspace:` or `file:` specifier into `packages/` doesn't resolve there. Plugins that need the same code import it from a package under `packages/` that `release.yml` publishes to npm, as `@bendrucker/claude-hooks` is. Declare it at an exact published version, which the checkout installs as a cached install does, and Renovate moves the pin after each publish. CI installs each such dependency from its checkout instead, with `bun run plugin-lockfiles install --local-packages`, so a change under `packages/` fails the plugins that use it before it publishes, and selects their plugin jobs. Checkout-only code, such as eval harnesses and repo tooling, imports `packages/` by relative path. Run `bun scripts/check-plugin-imports.ts` to verify.

That manifest belongs at the plugin root, never under a skill. One manifest per plugin covers every skill in it, and a skill's scripts resolve against the plugin root's `node_modules`. Nothing installs a nested manifest, in the checkout or the cache, so its imports fail at runtime. `bun run plugin-lockfiles check` fails on one. Eval harnesses under `plugins/<name>/evals/` keep their own manifests, since they run from the checkout and never ship.

### Lockfiles

A plugin declaring dependencies also commits `package-lock.json` beside its `package.json`. Claude Code installs a plugin's dependencies when it caches the plugin, at install, at update, and at session start on a machine that has not cached it yet. That install runs only when it finds a lockfile, and a plugin carrying the manifest alone is skipped with nothing written to the debug log. Its scripts then fail on an unresolved import the first time anything invokes them.

Renovate keeps these lockfiles current itself, since npm run inside a plugin resolves against that plugin alone. Generate a missing one with `bun run plugin-lockfiles generate`. `bun run plugin-lockfiles check` fails when a plugin is missing one or when its lockfile and manifest disagree, which is what makes `npm ci` fail under a frozen install.

The install passes `--ignore-scripts` and gives up after 60 seconds. A dependency that compiles in a lifecycle script has no `node_modules` to load at runtime, so it needs its own bootstrap into `${CLAUDE_PLUGIN_DATA}`. Prebuilt platform packages, which is how `sharp`, `@napi-rs/canvas`, and `@duckdb/node-api` ship, install and load fine.

Declare a package that plugin code imports only with `import type` in `devDependencies`. `@anthropic-ai/claude-agent-sdk` is the common case, and as a runtime dependency it pulls in a 193 MB native binary per plugin. The install runs a bare `npm ci`, so a plugin with `devDependencies` also ships a `.npmrc` holding `omit=dev`, which `bun run plugin-lockfiles check` enforces.

Prefer npm's lockfile over `bun.lock`. Claude Code runs the matched lockfile's package manager from the user's PATH with no fallback, so an npm lockfile reaches installers without bun.
