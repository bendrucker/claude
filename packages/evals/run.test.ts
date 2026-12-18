import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { z } from "zod";
import {
  collectTraces,
  keepCases,
  pluginErrors,
  prepare,
  HOOK_BIN,
  sessionEnv,
  splitCases,
  splitKeepTemp,
  withAblation,
  strayArgs,
} from "./run";
import { casePlugins, withDependencies } from "./suite";
import { openInvocation, siblingLinks } from "./wrap";

let repo: string;

const files: Record<string, string> = {
  "plugins/p/.claude-plugin/plugin.json": '{"name":"p"}',
  "plugins/p/skills/s/SKILL.md": "committed skill",
  "plugins/q/.claude-plugin/plugin.json":
    '{"name":"q","dependencies":["r"],"userConfig":{"stack":{"default":""},"auto":{"default":true},"token":{}}}',
  "plugins/q/skills/t/SKILL.md":
    '!`ctx --stack "${user_config.stack}"`\nauto: ${user_config.auto}, token: ${user_config.token}',
  "plugins/r/.claude-plugin/plugin.json": '{"name":"r","dependencies":["s","q"]}',
  "plugins/s/.claude-plugin/plugin.json": '{"name":"s","dependencies":["up@elsewhere"]}',
  "plugins/bad/.claude-plugin/plugin.json": '{"name":"bad","dependencies":["missing"]}',
  "plugins/p/evals/suite/one/case.yaml": "plugins: [../../.., ../../../../q]\n",
  "plugins/p/evals/suite/one/prompt.md": "committed prompt",
  "plugins/p/evals/suite/suite.yaml": "stage: [packages/stubs]\ngraders:\n  fired: '*'\n",
  "packages/stubs/install.sh": "committed stub",
  "plugins/p/evals/suite/graders/fired.md": "shared grader",
  "user/skills/tdd/SKILL.md":
    "---\ndisable-model-invocation: true\n---\ncommitted user skill [v](../other/LANGUAGE.md)",
  "user/rules/ts.md": "committed rule",
  "user/skills/other/LANGUAGE.md": "sibling vocabulary",
  "evals/user/tdd/suite.yaml":
    'wrap:\n  skills: [user/skills/tdd]\n  context: [user/rules/ts.md]\ncollect: [out.ts, "it\'s/nested", never.ts]\n',
  "evals/user/tdd/one/case.yaml": "plugins: [../..]\n",
  "plugins/p/evals/ctx/suite.yaml": "context: [user/rules/ts.md]\n",
  "plugins/p/evals/ctx/one/case.yaml": "plugins: [../../..]\n",
};

beforeAll(async () => {
  // A pre-commit hook exports GIT_DIR and GIT_INDEX_FILE, which would point the fixture repo's git at the outer one.
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("GIT_")) {
      delete process.env[key];
    }
  }
  repo = mkdtempSync(join(tmpdir(), "run-repo-"));
  await Promise.all(Object.entries(files).map(([p, body]) => Bun.write(join(repo, p), body)));
  await $`git init -q && git add -A && git -c commit.gpgsign=false -c user.name=t -c user.email=t@t commit -qm init`
    .cwd(repo)
    .quiet();
  await Promise.all([
    Bun.write(join(repo, "plugins/p/skills/s/SKILL.md"), "working skill"),
    Bun.write(join(repo, "plugins/p/evals/suite/one/prompt.md"), "working prompt"),
    Bun.write(join(repo, "user/skills/tdd/SKILL.md"), "working user skill"),
    Bun.write(join(repo, "packages/stubs/install.sh"), "working stub"),
    Bun.write(join(repo, "user/rules/ts.md"), "working rule"),
  ]);
});

const read = (path: string) => Bun.file(path).text();

test("casePlugins resolves each case's plugins and their dependencies against the repo", async () => {
  expect(await casePlugins(repo, "plugins/p/evals/suite")).toEqual([
    "plugins/p",
    "plugins/q",
    "plugins/r",
    "plugins/s",
  ]);
});

test("withDependencies rejects a dependency with no sibling plugin", async () => {
  const failure = await withDependencies(repo, ["plugins/bad"]).catch((error: unknown) => error);
  expect(String(failure)).toContain("plugins/missing is not a plugin");
});

describe("prepare", () => {
  test.each([
    { ref: "HEAD", skill: "committed skill" },
    { ref: undefined, skill: "working skill" },
  ])("stages plugins at ref $ref beside the working-tree suite", async ({ ref, skill }) => {
    const { target, evalDir } = await prepare(repo, "plugins/p/evals/suite", ref);
    expect(evalDir).toBe("p/evals/suite");
    expect(await read(join(target, "p/skills/s/SKILL.md"))).toBe(skill);
    expect(await read(join(target, ".foreign/up/.claude-plugin/plugin.json"))).toBe(
      '{"name":"up"}',
    );
    expect(await read(join(target, evalDir, "one/case.yaml"))).toMatchInlineSnapshot(`
      "plugins:
        [
          ../../..,
          ../../../../q,
          ../../../../r,
          ../../../../s,
          ../../../../.foreign/up
        ]
      "
    `);
    expect(await read(join(target, evalDir, "one/prompt.md"))).toBe("working prompt");
    expect(await read(join(target, evalDir, "one/graders/fired.md"))).toBe("shared grader");
    expect(await Bun.file(join(target, evalDir, "graders/fired.md")).exists()).toBe(false);
    expect(await read(join(target, "../packages/stubs/install.sh"))).toBe("working stub");
  });

  test("removes a staged path and keeps the rest of the plugin", async () => {
    const { target } = await prepare(repo, "plugins/p/evals/suite", undefined, [
      "plugins/p/skills/s",
      "plugins/q/.claude-plugin/plugin.json",
    ]);
    expect(await Bun.file(join(target, "p/skills/s/SKILL.md")).exists()).toBe(false);
    expect(await Bun.file(join(target, "q/.claude-plugin/plugin.json")).exists()).toBe(false);
    expect(await Bun.file(join(target, "q/skills/t/SKILL.md")).exists()).toBe(true);
    expect(await Bun.file(join(target, "p/.claude-plugin/plugin.json")).exists()).toBe(true);
  });

  test.each<{ name: string; remove: string; message: string }>([
    { name: "a missing path", remove: "plugins/p/skills/nope", message: "does not exist" },
    { name: "a path inside the suite", remove: "plugins/p/evals/suite/one", message: "outside" },
    { name: "a path in an unstaged plugin", remove: "plugins/bad", message: "outside" },
    { name: "a path outside every plugin", remove: "packages/stubs", message: "outside" },
    { name: "a path that climbs out", remove: "plugins/p/../x", message: "outside" },
  ])("rejects $name", async ({ remove, message }) => {
    const failure = await prepare(repo, "plugins/p/evals/suite", undefined, [remove]).catch(
      (error: unknown) => error,
    );
    expect(String(failure)).toContain(message);
  });

  test("rejects --remove on a wrapped suite", async () => {
    const failure = await prepare(repo, "evals/user/tdd", undefined, ["user/skills/tdd"]).catch(
      (error: unknown) => error,
    );
    expect(String(failure)).toContain("wrapped");
  });

  test("fills userConfig placeholders that have a default", async () => {
    const { target } = await prepare(repo, "plugins/p/evals/suite", undefined);
    expect(await read(join(target, "q/skills/t/SKILL.md"))).toBe(
      '!`ctx --stack ""`\nauto: true, token: ${user_config.token}',
    );
  });

  test("wraps skills and context that are not a plugin", async () => {
    const { target, evalDir } = await prepare(repo, "evals/user/tdd", "HEAD");
    expect(evalDir).toBe("evals");
    expect(await read(join(target, ".claude-plugin/plugin.json"))).toContain('"name": "user"');
    expect(await read(join(target, "skills/tdd/SKILL.md"))).toBe(
      "---\n---\ncommitted user skill [v](../other/LANGUAGE.md)",
    );
    expect(await read(join(target, "skills/other/LANGUAGE.md"))).toBe("sibling vocabulary");
    expect(await read(join(target, "context/ts.md"))).toBe("committed rule");
    expect(await read(join(target, "hooks/hooks.json"))).toContain("SessionStart");
    expect(await Bun.file(join(target, "evals/one/case.yaml")).exists()).toBe(true);
  });

  test("adds a context plugin whose hook injects the working-tree context files", async () => {
    const { target, evalDir } = await prepare(repo, "plugins/p/evals/ctx", "HEAD");
    const caseDir = join(target, evalDir, "one");
    expect(await read(join(caseDir, "case.yaml"))).toBe("plugins: [ ../../.., ./context ]\n");
    const Hooks = z.object({
      hooks: z.object({
        SessionStart: z.tuple([z.object({ hooks: z.tuple([z.object({ command: z.string() })]) })]),
      }),
    });
    const hooks = Hooks.parse(await Bun.file(join(caseDir, "context/hooks/hooks.json")).json());
    const command = hooks.hooks.SessionStart[0].hooks[0].command;
    const stdout = await $`bash -c ${command}`
      .env({ ...process.env, CLAUDE_PLUGIN_ROOT: join(caseDir, "context") })
      .text();
    expect(z.unknown().parse(JSON.parse(stdout))).toEqual({
      hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: "working rule" },
    });
  });

  test("rejects top-level context on a wrapped suite", async () => {
    await Bun.write(
      join(repo, "evals/user/both/suite.yaml"),
      "wrap: {}\ncontext: [user/rules/ts.md]\n",
    );
    await Bun.write(join(repo, "evals/user/both/one/case.yaml"), "plugins: [../..]\n");
    const failure = await prepare(repo, "evals/user/both", undefined).catch(
      (error: unknown) => error,
    );
    expect(String(failure)).toContain("wrap.context");
  });

  test("adds a collector whose hook copies the collect paths into the config dir", async () => {
    const { target, evalDir } = await prepare(repo, "evals/user/tdd", undefined);
    const caseDir = join(target, evalDir, "one");
    expect(await read(join(caseDir, "case.yaml"))).toBe("plugins: [ ../.., ./collect ]\n");
    const Hooks = z.object({
      hooks: z.object({
        Stop: z.tuple([z.object({ hooks: z.tuple([z.object({ command: z.string() })]) })]),
      }),
    });
    const hooks = Hooks.parse(await Bun.file(join(caseDir, "collect/hooks/hooks.json")).json());
    const cwd = mkdtempSync(join(tmpdir(), "collect-cwd-"));
    const config = mkdtempSync(join(tmpdir(), "collect-config-"));
    await Bun.write(join(cwd, "out.ts"), "written");
    await Bun.write(join(cwd, "it's/nested/deep.ts"), "nested");
    const command = hooks.hooks.Stop[0].hooks[0].command;
    await $`bash -c ${command}`.cwd(cwd).env({ ...process.env, CLAUDE_CONFIG_DIR: config });
    expect(await read(join(config, "collected/out.ts"))).toBe("written");
    expect(await read(join(config, "collected/it's/nested/deep.ts"))).toBe("nested");
    expect(await Bun.file(join(config, "collected/never.ts")).exists()).toBe(false);
  });
});

test("collectTraces copies kept traces and collected files beside the results and removes the runner's temp dirs", async () => {
  const output = mkdtempSync(join(tmpdir(), "run-output-"));
  const kept = mkdtempSync(join(tmpdir(), "e-"));
  const trace = join(kept, "out/trace.jsonl");
  await Bun.write(trace, '{"type":"result","result":"reply"}');
  const runs = [{ tracePath: trace }, { tracePath: join(kept, "gone/trace.jsonl") }, {}];
  await Bun.write(
    join(output, "aggregate-result.json"),
    JSON.stringify({ cases: [{ name: "one", arms: { with: runs } }] }),
  );
  await Bun.write(join(kept, "config/collected/adapter.ts"), "export default {}");
  await collectTraces(output, ["adapter.ts", "never-written.ts"]);
  expect(await read(join(output, "traces/one-with-0.jsonl"))).toContain("reply");
  expect(await read(join(output, "artifacts/one-with-0/adapter.ts"))).toBe("export default {}");
  expect(await Bun.file(join(output, "artifacts/one-with-0/never-written.ts")).exists()).toBe(
    false,
  );
  expect(await Bun.file(join(output, "traces/one-with-1.jsonl")).exists()).toBe(false);
  expect(await Bun.file(trace).exists()).toBe(false);
});

test("collectTraces with keep leaves the runner's temp dirs where the aggregate's tracePath points", async () => {
  const output = mkdtempSync(join(tmpdir(), "run-output-"));
  const kept = mkdtempSync(join(tmpdir(), "e-"));
  const trace = join(kept, "out/trace.jsonl");
  await Bun.write(trace, '{"type":"result","result":"reply"}');
  await Bun.write(join(kept, "home/cwd/package.json"), "{}");
  await Bun.write(
    join(output, "aggregate-result.json"),
    JSON.stringify({ cases: [{ name: "one", arms: { with: [{ tracePath: trace }] } }] }),
  );
  await collectTraces(output, [], { keep: true });
  expect(await read(join(output, "traces/one-with-0.jsonl"))).toContain("reply");
  expect(await read(join(kept, "home/cwd/package.json"))).toBe("{}");
});

test.each<{ args: string[]; keep: boolean; rest: string[] }>([
  { args: ["--keep-temp", "--tag", "dev"], keep: true, rest: ["--tag", "dev"] },
  { args: ["--tag", "dev"], keep: false, rest: ["--tag", "dev"] },
])("splitKeepTemp($args)", ({ args, keep, rest }) => {
  expect(splitKeepTemp(args)).toEqual([keep, rest]);
});

test.each<{ args: string[]; ablation: string | undefined; out: string[] }>([
  { args: ["--runs", "2"], ablation: "none", out: ["--ablation", "none", "--runs", "2"] },
  { args: ["--ablation", "with-without"], ablation: "none", out: ["--ablation", "with-without"] },
  { args: ["--ablation=with-without"], ablation: "none", out: ["--ablation=with-without"] },
  { args: ["--runs", "2"], ablation: undefined, out: ["--runs", "2"] },
])("withAblation($args, $ablation)", ({ args, ablation, out }) => {
  expect(withAblation(args, ablation)).toEqual(out);
});

test.each([
  {
    name: "drops the key and keeps the rest",
    skill: "---\nname: tdd\ndisable-model-invocation: true\n---\n\n# TDD\n",
  },
  { name: "leaves a model-invocable skill alone", skill: "---\nname: tdd\n---\n\n# TDD\n" },
  { name: "leaves a file without frontmatter alone", skill: "# TDD\n" },
])("openInvocation $name", ({ skill }) => {
  expect(openInvocation(skill)).toMatchSnapshot();
});

test.each<{ url: string; expected: string[] }>([
  { url: "../other/LANGUAGE.md", expected: ["user/skills/other/LANGUAGE.md"] },
  { url: "../other/LANGUAGE.md#depth", expected: ["user/skills/other/LANGUAGE.md"] },
  { url: "references/local.md", expected: [] },
  { url: "../../rules/ts.md", expected: [] },
  { url: "https://example.com/x.md", expected: [] },
  { url: "#section", expected: [] },
])("siblingLinks resolves $url", ({ url, expected }) => {
  const text = `See [it](${url}).`;
  expect(siblingLinks("user/skills/tdd", "user/skills/tdd/SKILL.md", text)).toEqual(expected);
});

test.each<{ args: string[]; cases: string[]; rest: string[] }>([
  { args: ["--case", "a", "--case=b*", "--runs", "2"], cases: ["a", "b*"], rest: ["--runs", "2"] },
  { args: ["--tag", "dev"], cases: [], rest: ["--tag", "dev"] },
])("splitCases($args)", ({ args, cases, rest }) => {
  expect(splitCases(args)).toEqual([cases, rest]);
});

test("keepCases prunes staged cases to those any glob matches", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cases-"));
  await Promise.all(
    ["quiet-a", "quiet-b", "loud", "examples", "results"].map((d) =>
      Bun.write(join(dir, d, "case.yaml"), ""),
    ),
  );
  await Bun.write(join(dir, "data", "index.duckdb"), "");
  expect(await keepCases(dir, ["quiet-*", "{loud,none}"])).toEqual(["loud", "quiet-a", "quiet-b"]);
  expect(await keepCases(dir, ["quiet-[a]"])).toEqual(["quiet-a"]);
  expect(await Bun.file(join(dir, "quiet-b/case.yaml")).exists()).toBe(false);
  expect(await Bun.file(join(dir, "examples/case.yaml")).exists()).toBe(true);
  expect(await Bun.file(join(dir, "data/index.duckdb")).exists()).toBe(true);
  expect(keepCases(dir, ["nope"])).rejects.toThrow("No case matches");
});

describe("pluginErrors", () => {
  const init = (errors: unknown) =>
    `${JSON.stringify({ type: "system", subtype: "hook_started" })}\n${JSON.stringify({ type: "system", subtype: "init", plugin_errors: errors })}\n`;

  test("lists each init plugin error by case, arm, and run", async () => {
    const output = mkdtempSync(join(tmpdir(), "run-output-"));
    const runs = [{}, {}];
    await Bun.write(
      join(output, "aggregate-result.json"),
      JSON.stringify({ cases: [{ name: "one", arms: { with: runs, without: runs } }] }),
    );
    const error = { plugin: "gitlab@inline", type: "dependency-unsatisfied", message: "no git" };
    await Bun.write(join(output, "traces/one-with-1.jsonl"), init([error]));
    await Bun.write(join(output, "traces/one-with-0.jsonl"), init([]));
    await Bun.write(join(output, "traces/one-without-0.jsonl"), init(null));
    expect(await pluginErrors(output)).toEqual([
      "one/with/1: gitlab@inline dependency-unsatisfied: no git",
    ]);
  });

  test("is empty without a result", async () => {
    expect(await pluginErrors(mkdtempSync(join(tmpdir(), "run-output-")))).toEqual([]);
  });
});

test.each<{ name: string; args: string[]; stray: string[] }>([
  { name: "only the suite", args: ["s"], stray: [] },
  { name: "runner args after --", args: ["s", "--", "--case", "a"], stray: [] },
  {
    name: "run.ts flags before --",
    args: ["--ref", "main", "s", "--label=x", "--adapter", "./a.ts", "--", "--runs", "2"],
    stray: [],
  },
  {
    name: "a runner flag before --",
    args: ["s", "--case", "a", "--", "--runs", "2"],
    stray: ["--case", "a"],
  },
  { name: "runner args without --", args: ["s", "--runs", "2"], stray: ["--runs", "2"] },
])("strayArgs with $name", ({ args, stray }) => {
  expect(strayArgs(args)).toEqual(stray);
});

describe("sessionEnv", () => {
  test("drops API credentials and the host shell prefix", () => {
    expect(
      sessionEnv({
        ANTHROPIC_API_KEY: "k",
        CLAUDE_CODE_SHELL_PREFIX: "/usr/local/bin/wrap",
        HOME: "/h",
      }),
    ).toEqual({ HOME: "/h" });
  });

  test("puts the hook shims ahead of PATH", () => {
    expect(sessionEnv({ PATH: "/usr/bin" }).PATH).toBe(`${HOOK_BIN}:/usr/bin`);
  });
});
