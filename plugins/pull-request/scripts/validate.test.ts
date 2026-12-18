import { afterEach, beforeEach, describe, expect, it, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { endorse } from "./endorsement";
import { processInput as processHook } from "./validate";
import type { HookInput, Waivers } from "./validate";

const NO_WAIVERS: Waivers = {
  endorsements: null,
  currentBody: () => Promise.resolve(null),
};

function processInput(input: HookInput, events?: string, waivers: Waivers = NO_WAIVERS) {
  return processHook(input, events, waivers);
}

function getPermissionDecision(result: Awaited<ReturnType<typeof processInput>>) {
  const output = result?.hookSpecificOutput;
  if (output && "permissionDecision" in output) {
    return output.permissionDecision;
  }
  return undefined;
}

function getAdditionalContext(result: Awaited<ReturnType<typeof processInput>>) {
  const output = result?.hookSpecificOutput;
  if (output && "additionalContext" in output) {
    return output.additionalContext;
  }
  return undefined;
}

function getDenyReason(result: Awaited<ReturnType<typeof processInput>>) {
  const output = result?.hookSpecificOutput;
  if (output && "permissionDecisionReason" in output) {
    return output.permissionDecisionReason;
  }
  return undefined;
}

function getUpdatedCommand(result: Awaited<ReturnType<typeof processInput>>) {
  const output = result?.hookSpecificOutput;
  const updatedInput = output && "updatedInput" in output ? output.updatedInput : undefined;
  return typeof updatedInput?.command === "string" ? updatedInput.command : undefined;
}

describe("processInput", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), "validate-test-"));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  const repoRoot = join(import.meta.dir, "..", "..", "..");
  const headSha = spawnSync("git", ["rev-parse", "HEAD"], {
    cwd: repoRoot,
    encoding: "utf8",
  })
    .stdout.trim()
    .slice(0, 12);

  function createInput(command: string, cwd?: string): HookInput {
    return {
      tool_input: { command },
      ...(cwd != null && cwd !== "" && { cwd }),
    };
  }

  describe("validation events", () => {
    async function validateAs(session: string | undefined): Promise<string> {
      const events = join(tempDir, "mod-events");
      const body = join(tempDir, "body.md");
      await Bun.write(
        body,
        `${"Adds words. ".repeat(80)}\n\n| a | b |\n| - | - |\n| one | two |\n`,
      );
      const input = createInput(`gh pr create --title "x: y" --body-file ${body}`);
      await processInput(
        { ...input, ...(session !== undefined && { session_id: session }) },
        events,
      );
      return events;
    }

    it("records the rules that fired and the measured structure", async () => {
      const events = await validateAs("s-1");
      const text = await Bun.file(join(events, "s-1", "pull-request.validate.jsonl")).text();
      const record: unknown = JSON.parse(text);
      expect(record).toMatchObject({
        event_name: "pull-request.body.validate",
        severity_text: "WARN",
        attributes: {
          verb: "gh pr create",
          rules: ["run-on-prose", "structure-limits"],
          proseWords: 160,
          visibleWords: 160,
          hiddenWords: 4,
          "session.id": "s-1",
        },
      });
    });

    it("denies an over-limit body on every create and edit", async () => {
      const events = join(tempDir, "mod-events");
      const body = join(tempDir, "body.md");
      await Bun.write(body, "Adds words. ".repeat(80));
      const run = (verb: string) =>
        processInput(
          {
            ...createInput(`gh pr ${verb} --body-file ${body}`),
            session_id: "s-2",
          },
          events,
        );
      const verbs = ["edit 1", "create --title 'x: y'", "create --title 'x: y'", "edit 1"];
      const results = await Promise.all(verbs.map(run));
      for (const result of results) {
        expect(getDenyReason(result)).toContain(
          "visible words 160 > 150, cut at least 10, aiming for 142",
        );
      }
    });

    describe("structure limits Ben has already accepted", () => {
      const over = "Adds words. ".repeat(80);
      // 175 visible words in short paragraphs, like a body Ben wrote on the PR.
      const bens = Array.from(
        { length: 25 },
        () => "Ben wrote this paragraph himself on GitHub.",
      ).join("\n\n");
      const details =
        "<details>\n<summary>Research</summary>\n\nA panel Claude added.\n\n</details>";

      async function runWith(
        command: (file: string) => string,
        body: string,
        waivers: Partial<Waivers>,
        session = "s-3",
      ) {
        const file = join(tempDir, "pr-body-topic.md");
        await Bun.write(file, body);
        const events = join(tempDir, "mod-events");
        const result = await processInput(
          { ...createInput(command(file)), session_id: session },
          events,
          { ...NO_WAIVERS, ...waivers },
        );
        const log = join(events, session, "pull-request.validate.jsonl");
        const record: unknown = JSON.parse(await Bun.file(log).text());
        return { result, record };
      }

      async function endorsed(text: string): Promise<string> {
        const dir = join(tempDir, "endorsed");
        await endorse(text, dir);
        return dir;
      }

      it("passes a body Ben approved in review", async () => {
        const endorsements = await endorsed(over);
        const { result, record } = await runWith(
          (file) => `gh pr create --title "x: y" --body-file ${file}`,
          over,
          { endorsements },
        );
        expect(getDenyReason(result)).toBeUndefined();
        expect(record).toMatchObject({
          attributes: { structure_waiver: "endorsed" },
        });
      });

      it("denies a body Claude changed after Ben approved it", async () => {
        const endorsements = await endorsed(over);
        const { result, record } = await runWith(
          (file) => `gh pr create --title "x: y" --body-file ${file}`,
          `${over}\n\nOne more line.`,
          { endorsements },
        );
        expect(getDenyReason(result)).toContain("visible words 163 > 150");
        expect(record).toMatchObject({
          attributes: { structure_waiver: null },
        });
      });

      it("passes an edit that keeps the PR's own over-limit text", async () => {
        const { result, record } = await runWith(
          (file) => `gh pr edit 4794 --repo o/r --body-file ${file}`,
          `${bens}\n\n${details}`,
          { currentBody: () => Promise.resolve(bens) },
        );
        expect(getDenyReason(result)).toBeUndefined();
        expect(record).toMatchObject({
          attributes: { structure_waiver: "current-body" },
        });
      });

      it("denies an edit that adds visible words past the PR's current body", async () => {
        const { result } = await runWith(
          (file) => `gh pr edit 4794 --body-file ${file}`,
          `${bens}\n\nClaude adds a visible sentence here.`,
          { currentBody: () => Promise.resolve(bens) },
        );
        expect(getDenyReason(result)).toContain(
          "visible words 181 > 175, cut at least 6, aiming for 166). A limit the PR's current body already exceeds holds at that body's count.",
        );
      });

      it("asks for the current body of the PR the edit names", async () => {
        const seen: string[] = [];
        await runWith((file) => `gh pr edit 4794 --body-file ${file}`, over, {
          currentBody: (command) => {
            seen.push(command);
            return Promise.resolve(null);
          },
        });
        expect(seen).toHaveLength(1);
        expect(seen[0]).toContain("gh pr edit 4794");
      });
    });

    it("records nothing without a session", async () => {
      const events = await validateAs(undefined);
      expect(await Bun.file(join(events, "s-1", "pull-request.validate.jsonl")).exists()).toBe(
        false,
      );
    });
  });

  describe("evidence", () => {
    const evidence = "## Evidence\n\n```\n$ bun test\nRan 34 tests across 5 files.\n```";

    async function run(
      command: (file: string) => string,
      body: string,
      waivers: Partial<Waivers> = {},
    ) {
      const file = join(tempDir, "pr-body-topic.md");
      await Bun.write(file, body);
      return processInput(createInput(command(file), repoRoot), undefined, {
        ...NO_WAIVERS,
        ...waivers,
      });
    }

    it("passes a new PR that states its evidence in the paragraph", async () => {
      const result = await run(
        (file) => `gh pr create --title T --body-file ${file}`,
        "Routes the login alert to the integrations channel. Its last fire was a real login rejection.",
      );
      expect(result).toBeNull();
    });

    it("reads counts in fenced output as output, not prose", async () => {
      const result = await run(
        (file) => `glab mr create --title T --description-file ${file}`,
        `Adds a flag.\n\n${evidence}`,
      );
      expect(result).toBeNull();
    });

    it("passes an edit that drops the PR's evidence section", async () => {
      const result = await run((file) => `gh pr edit 12 --body-file ${file}`, "Adds a flag.", {
        currentBody: () => Promise.resolve(`Adds a flag.\n\n${evidence}`),
      });
      expect(result).toBeNull();
    });

    it("denies a section that echoes the diff", async () => {
      const result = await run(
        (file) => `gh pr create --title T --body-file ${file}`,
        "Adds a flag.\n\n## Evidence\n\n```diff\n-  channel: ops\n+  channel: integrations\n```",
      );
      expect(getDenyReason(result)).toContain("repeats the diff");
    });

    it("denies a section that only claims the tests pass", async () => {
      const result = await run(
        (file) => `gh pr create --title T --body-file ${file}`,
        "Adds a flag.\n\n## Evidence\n\nAll tests pass and CI is green.",
      );
      expect(getDenyReason(result)).toContain("asserts a result without showing it");
    });

    it("denies fenced output this session never printed", async () => {
      const ran = [
        JSON.stringify({
          type: "assistant",
          message: {
            content: [
              {
                type: "tool_use",
                id: "t1",
                name: "Bash",
                input: { command: "bun test" },
              },
            ],
          },
        }),
        JSON.stringify({
          type: "user",
          message: {
            content: [
              {
                type: "tool_result",
                tool_use_id: "t1",
                content: "Ran 3 tests across 1 file.",
              },
            ],
          },
        }),
      ].join("\n");
      const result = await run(
        (file) => `gh pr create --title T --body-file ${file}`,
        `Adds a flag.\n\n${evidence}`,
        { transcript: () => Promise.resolve(ran) },
      );
      expect(getDenyReason(result)).toContain('"Ran 34 tests across 5 files."');
    });

    it("passes a flawed section Ben approved", async () => {
      const claim = "Adds a flag.\n\n## Evidence\n\nAll tests pass.";
      const endorsements = join(tempDir, "endorsed");
      await endorse(claim, endorsements);
      const result = await run((file) => `gh pr create --title T --body-file ${file}`, claim, {
        endorsements,
      });
      expect(getPermissionDecision(result)).not.toBe("deny");
    });
  });

  it("returns null when command has no --body-file", async () => {
    const result = await processInput(createInput("gh pr create --title 'Test'"));
    expect(result).toBeNull();
  });

  // A dispatch that escapes the `if` rules must stay inert, including one that
  // names a body file the hook must not read.
  test.each<[string]>([["ls -la"], ["cat /tmp/body.md"], ["{ echo one; echo two; }"]])(
    "returns null for unrelated command %p",
    async (command) => {
      expect(await processInput(createInput(command))).toBeNull();
    },
  );

  // A PR command quoted inside another program's argument is prose, not an
  // invocation, so the hook never reaches the body file its text names.
  test.each<[string]>([
    ["bun url.ts add --notes 'retry with gh pr edit 12 --body-file /nonexistent.md'"],
    [
      'bun url.ts add --notes "Blocked.\nRun gh pr edit 12 --body-file /nonexistent.md\nThen push."',
    ],
  ])("returns null for %p, where the PR command is an argument", async (command) => {
    expect(await processInput(createInput(command))).toBeNull();
  });

  // The round trip: read the PR, edit the file, write it back. The hook runs
  // before the shell, so no body it could read is the one the CLI sends.
  test.each<[string]>([
    [
      "gh pr view 12 --json body -q .body > /nonexistent.md && gh pr edit 12 --body-file /nonexistent.md",
    ],
    [
      "glab mr view 3 --output json | jq -r .description > /nonexistent.md && glab mr update 3 --description-file /nonexistent.md",
    ],
  ])("returns null for %p, a round trip through the same PR", async (command) => {
    expect(await processInput(createInput(command))).toBeNull();
  });

  it("denies a generator writing the body file it will pass", async () => {
    const result = await processInput(
      createInput("printf 'Prose.' > /nonexistent.md && gh pr edit 12 --body-file /nonexistent.md"),
    );
    expect(getPermissionDecision(result)).toBe("deny");
    expect(getDenyReason(result)).toContain("/nonexistent.md");
  });

  it("returns null when tool_input has no command", async () => {
    const result = await processInput({ tool_input: {} });
    expect(result).toBeNull();
  });

  // A skipped check must not read as a clean body, so the one case the hook
  // cannot inspect is the one case it refuses outright.
  test.each<[string, string]>([
    ["gh pr create --body-file /nonexistent.md", "/nonexistent.md"],
    ['glab mr create --description "$(cat /nonexistent.md)"', "/nonexistent.md"],
    ['glab mr create --description "$(git log --oneline)"', "$(git log --oneline)"],
    ["glab mr update 3 --description-file -", "standard input"],
  ])("denies %p, which it cannot read", async (command, fragment) => {
    const result = await processInput(createInput(command));
    expect(getPermissionDecision(result)).toBe("deny");
    expect(getDenyReason(result)).toContain(fragment);
    expect(getDenyReason(result)).toContain("none of the body checks ran");
  });

  it("returns null for valid body", async () => {
    const bodyFile = join(tempDir, "body.md");
    await Bun.write(
      bodyFile,
      "## Summary\nFixes a bug\n\n## Evidence\n\nThe resolver returns the cached entry now.",
    );
    const result = await processInput(createInput(`gh pr create --body-file ${bodyFile}`));
    expect(result).toBeNull();
  });

  // Every shape a PR/MR body arrives in, bound to the same deny. The GitLab
  // rows are the ones the hook used to wave through: a `--description` value is
  // the only way `glab` took a body before `--description-file`, and neither
  // reached the checks.
  test.each<[string, (body: string) => string]>([
    ["gh pr create --body-file", (body) => `gh pr create --title T --body-file ${body}`],
    ["gh pr edit --body-file", (body) => `gh pr edit 12 --body-file ${body}`],
    ["gh pr create --body", (body) => `gh pr create --title T --body "$(cat ${body})"`],
    [
      "glab mr create --description-file",
      (body) => `glab mr create --title T --description-file ${body}`,
    ],
    ["glab mr update --description-file", (body) => `glab mr update 3 --description-file ${body}`],
    [
      "glab mr create --description",
      (body) => `glab mr create --title T --description "$(cat ${body})"`,
    ],
    ["glab mr update --description", (body) => `glab mr update 3 --description "$(cat ${body})"`],
    ["glab mr update -d", (body) => `glab mr update 3 -d "$(cat ${body})"`],
  ])("checks the body behind %s", async (_form, build) => {
    const bodyFile = join(tempDir, "body.md");
    await Bun.write(bodyFile, "Reshapes the resolver. Added 5 tests.");
    const result = await processInput(createInput(build(bodyFile), repoRoot));
    expect(getPermissionDecision(result)).toBe("deny");
    expect(getDenyReason(result)).toContain("test counts");
  });

  // The body file does not exist when the hook runs: the same command writes
  // it. The heredoc is the body.
  it("validates a body written by a heredoc in the same command", async () => {
    const bodyFile = join(tempDir, "body.md");
    const command = `mkdir -p tmp && cat > ${bodyFile} <<'EOF'\nReshapes the resolver. Added 5 tests.\nEOF\ngh pr create --title T --body-file ${bodyFile}`;
    const result = await processInput(createInput(command, repoRoot));
    expect(getPermissionDecision(result)).toBe("deny");
    expect(getDenyReason(result)).toContain("test counts");
  });

  it("passes a clean body written by a heredoc in the same command", async () => {
    const bodyFile = join(tempDir, "body.md");
    const command = `cat > ${bodyFile} <<'EOF'\n## Summary\n\nFixes a bug.\n\n## Evidence\n\nThe resolver returns the cached entry now.\nEOF\ngh pr create --title T --body-file ${bodyFile}`;
    expect(await processInput(createInput(command, repoRoot))).toBeNull();
  });

  it("resolves a relative body file behind a cd", async () => {
    const bodyFile = join(tempDir, "sub", "body.md");
    await Bun.write(bodyFile, "Reshapes the resolver. Added 5 tests.");
    const result = await processInput(
      createInput("cd sub && gh pr create --title T --body-file body.md", tempDir),
    );
    expect(getPermissionDecision(result)).toBe("deny");
    expect(getDenyReason(result)).toContain("test counts");
  });

  it("denies body with test count", async () => {
    const bodyFile = join(tempDir, "body.md");
    await Bun.write(bodyFile, "## Test plan\nAdded 5 tests");
    const result = await processInput(createInput(`gh pr create --body-file ${bodyFile}`));
    expect(result).not.toBeNull();
    expect(getPermissionDecision(result)).toBe("deny");
  });

  it("denies a backticked real commit SHA", async () => {
    const bodyFile = join(tempDir, "body.md");
    await Bun.write(bodyFile, `Builds on \`${headSha}\`.`);
    const result = await processInput(
      createInput(`gh pr create --body-file ${bodyFile}`, repoRoot),
    );
    expect(getPermissionDecision(result)).toBe("deny");
    expect(getDenyReason(result)).toContain("auto-link");
  });

  it("reports a verified SHA once when the body also has a backticked ref", async () => {
    const bodyFile = join(tempDir, "body.md");
    await Bun.write(bodyFile, `Builds on \`${headSha}\`. Closes \`#12\`.`);
    const result = await processInput(
      createInput(`gh pr create --body-file ${bodyFile}`, repoRoot),
    );
    expect(getPermissionDecision(result)).toBe("deny");
    expect(getDenyReason(result)?.match(/auto-link/g)).toHaveLength(1);
  });

  it("does not warn on a bare commit SHA", async () => {
    const bodyFile = join(tempDir, "body.md");
    await Bun.write(
      bodyFile,
      `Builds on ${headSha}.\n\n## Evidence\n\nThe resolver returns the cached entry now.`,
    );
    const result = await processInput(
      createInput(`gh pr create --body-file ${bodyFile}`, repoRoot),
    );
    expect(result).toBeNull();
  });

  it("re-cases a sentence-case heading in the body file and lets the command run", async () => {
    const bodyFile = join(tempDir, "body.md");
    await Bun.write(
      bodyFile,
      "## Two fixes found while testing\n\nReshapes the resolver.\n\n## Evidence\n\nThe resolver returns the cached entry now.",
    );
    const result = await processInput(
      createInput(`gh pr create --body-file ${bodyFile}`, repoRoot),
    );
    expect(getPermissionDecision(result)).toBeUndefined();
    expect(getAdditionalContext(result)).toContain(
      '"Two fixes found while testing" → "Two Fixes Found While Testing"',
    );
    expect(await Bun.file(bodyFile).text()).toBe(
      "## Two Fixes Found While Testing\n\nReshapes the resolver.\n\n## Evidence\n\nThe resolver returns the cached entry now.",
    );
  });

  it("re-cases a relative body file behind a cd", async () => {
    const bodyFile = join(tempDir, "sub", "body.md");
    await Bun.write(
      bodyFile,
      "## Corpus results\n\nReshapes the resolver.\n\n## Evidence\n\nThe resolver returns the cached entry now.",
    );
    const result = await processInput(
      createInput("cd sub && gh pr create --title T --body-file body.md", tempDir),
    );
    expect(getAdditionalContext(result)).toContain(bodyFile);
    expect(await Bun.file(bodyFile).text()).toBe(
      "## Corpus Results\n\nReshapes the resolver.\n\n## Evidence\n\nThe resolver returns the cached entry now.",
    );
  });

  it("leaves the file alone and denies when another deny stands with the heading", async () => {
    const bodyFile = join(tempDir, "body.md");
    const body = "## Two fixes found while testing\n\nAdded 5 tests.";
    await Bun.write(bodyFile, body);
    const result = await processInput(
      createInput(`gh pr create --body-file ${bodyFile}`, repoRoot),
    );
    expect(getPermissionDecision(result)).toBe("deny");
    expect(getDenyReason(result)).toContain("Two Fixes Found While Testing");
    expect(getDenyReason(result)).toContain("test counts");
    expect(await Bun.file(bodyFile).text()).toBe(body);
  });

  // The file the command names does not exist yet: the command's own heredoc
  // would write it. There is nothing on disk to correct, so the fix goes into
  // the command's heredoc text instead of a deny.
  it("re-cases a heading inside a same-call heredoc instead of denying", async () => {
    const bodyFile = join(tempDir, "body.md");
    const command = `cat > ${bodyFile} <<'EOF'\n## Two fixes found while testing\n\nReshapes it.\n\n## Evidence\n\nThe resolver returns the cached entry now.\nEOF\ngh pr create --title T --body-file ${bodyFile}`;
    const result = await processInput(createInput(command, repoRoot));
    expect(getPermissionDecision(result)).toBeUndefined();
    expect(getAdditionalContext(result)).toContain(
      '"Two fixes found while testing" → "Two Fixes Found While Testing"',
    );
    expect(getUpdatedCommand(result)).toBe(
      `cat > ${bodyFile} <<'EOF'\n## Two Fixes Found While Testing\n\nReshapes it.\n\n## Evidence\n\nThe resolver returns the cached entry now.\nEOF\ngh pr create --title T --body-file ${bodyFile}`,
    );
    expect(await Bun.file(bodyFile).exists()).toBe(false);
  });

  // `updatedInput` replaces the whole tool_input object, so a field the splice
  // never touches has to ride along or Claude loses it off the corrected call.
  it("keeps other tool_input fields when splicing a heredoc correction", async () => {
    const command = `gh pr create --title T --body-file /dev/stdin <<'EOF'\n## Two fixes found while testing\n\nReshapes it.\n\n## Evidence\n\nThe resolver returns the cached entry now.\nEOF`;
    const result = await processInput({
      tool_input: { command, description: "Open the PR", timeout: 5000 },
      cwd: repoRoot,
    });
    const output = result?.hookSpecificOutput;
    const updatedInput = output && "updatedInput" in output ? output.updatedInput : undefined;
    expect(updatedInput).toMatchObject({
      description: "Open the PR",
      timeout: 5000,
    });
  });

  // A heredoc directly on the PR command's own stdin is the other shape the
  // hook's own "cat > <path> <<'EOF'" suggestion produces.
  it("re-cases a heading inside a heredoc fed directly to the PR command", async () => {
    const command = `gh pr create --title T --body-file /dev/stdin <<'EOF'\n## Two fixes found while testing\n\nReshapes it.\n\n## Evidence\n\nThe resolver returns the cached entry now.\nEOF`;
    const result = await processInput(createInput(command, repoRoot));
    expect(getPermissionDecision(result)).toBeUndefined();
    expect(getUpdatedCommand(result)).toBe(
      `gh pr create --title T --body-file /dev/stdin <<'EOF'\n## Two Fixes Found While Testing\n\nReshapes it.\n\n## Evidence\n\nThe resolver returns the cached entry now.\nEOF`,
    );
  });

  // `<<-` strips each line's leading tabs before the CLI sees the body, so the
  // stripped content no longer matches the command's own bytes at that span.
  // Splicing a correction back there would corrupt the command, so this shape
  // keeps denying.
  it("keeps denying a heading-case violation in a <<- heredoc", async () => {
    const bodyFile = join(tempDir, "body.md");
    const command = `cat > ${bodyFile} <<-'EOF'\n\t## Two fixes found while testing\n\n\tReshapes it.\n\n## Evidence\n\nThe resolver returns the cached entry now.\n\tEOF\ngh pr create --title T --body-file ${bodyFile}`;
    const result = await processInput(createInput(command, repoRoot));
    expect(getPermissionDecision(result)).toBe("deny");
    expect(getDenyReason(result)).toContain("Two Fixes Found While Testing");
  });

  // A heredoc splice only fires when heading case is the only deny, matching
  // the file-based correction's own rule.
  it("keeps denying a heredoc body when another deny stands with the heading", async () => {
    const bodyFile = join(tempDir, "body.md");
    const command = `cat > ${bodyFile} <<'EOF'\n## Two fixes found while testing\n\nAdded 5 tests.\nEOF\ngh pr create --title T --body-file ${bodyFile}`;
    const result = await processInput(createInput(command, repoRoot));
    expect(getPermissionDecision(result)).toBe("deny");
    expect(getDenyReason(result)).toContain("Two Fixes Found While Testing");
    expect(getDenyReason(result)).toContain("test counts");
  });

  it("denies a heading in an inline body instead of correcting it", async () => {
    const result = await processInput(
      createInput(`gh pr create --title T --body '## Two fixes found while testing'`, repoRoot),
    );
    expect(getPermissionDecision(result)).toBe("deny");
    expect(getDenyReason(result)).toContain("Two Fixes Found While Testing");
  });

  // A generator writing the same file replaces it after the hook reads it, so a
  // correction would never reach the PR. The two spellings of the path need not
  // match for it to be the same file.
  test.each<[string, (dir: string) => string]>([
    [
      "the same spelling",
      (dir) =>
        `generate > ${join(dir, "body.md")} && gh pr create -T --body-file ${join(dir, "body.md")}`,
    ],
    [
      "a relative generator and an absolute body file",
      (dir) =>
        `cd ${dir} && generate > body.md && gh pr create -T --body-file ${join(dir, "body.md")}`,
    ],
    [
      "an absolute generator and a relative body file",
      (dir) =>
        `cd ${dir} && generate > ${join(dir, "body.md")} && gh pr create -T --body-file body.md`,
    ],
  ])(
    "denies a heading in a body file the command regenerates, through %s",
    async (_name, build) => {
      const bodyFile = join(tempDir, "body.md");
      const body =
        "## Two fixes found while testing\n\nReshapes the resolver.\n\n## Evidence\n\nThe resolver returns the cached entry now.";
      await Bun.write(bodyFile, body);
      const result = await processInput(createInput(build(tempDir), repoRoot));
      expect(getPermissionDecision(result)).toBe("deny");
      expect(getDenyReason(result)).toContain("Two Fixes Found While Testing");
      expect(await Bun.file(bodyFile).text()).toBe(body);
    },
  );

  it("re-cases without retyping the whitespace the author wrote", async () => {
    const bodyFile = join(tempDir, "body.md");
    await Bun.write(
      bodyFile,
      "##  Two  fixes\tfound\n\nReshapes the resolver.\n\n## Evidence\n\nThe resolver returns the cached entry now.",
    );
    await processInput(createInput(`gh pr create --body-file ${bodyFile}`, repoRoot));
    expect(await Bun.file(bodyFile).text()).toBe(
      "##  Two  Fixes\tFound\n\nReshapes the resolver.\n\n## Evidence\n\nThe resolver returns the cached entry now.",
    );
  });

  it("leaves the body whole and denies when the correction cannot be written", async () => {
    const bodyFile = join(tempDir, "body.md");
    const body =
      "## Two fixes found while testing\n\nReshapes the resolver.\n\n## Evidence\n\nThe resolver returns the cached entry now.";
    await Bun.write(bodyFile, body);
    spawnSync("chmod", ["500", tempDir]);
    try {
      const result = await processInput(
        createInput(`gh pr create --body-file ${bodyFile}`, repoRoot),
      );
      expect(getPermissionDecision(result)).toBe("deny");
      expect(getDenyReason(result)).toContain("Two Fixes Found While Testing");
      expect(await Bun.file(bodyFile).text()).toBe(body);
    } finally {
      spawnSync("chmod", ["700", tempDir]);
    }
    expect(readdirSync(tempDir)).toEqual(["body.md"]);
  });

  it("re-cases once and stays silent on the retry", async () => {
    const bodyFile = join(tempDir, "body.md");
    await Bun.write(
      bodyFile,
      "## Null floor\n\nReshapes the resolver.\n\n## Evidence\n\nThe resolver returns the cached entry now.",
    );
    const command = `gh pr create --body-file ${bodyFile}`;
    await processInput(createInput(command, repoRoot));
    const corrected = await Bun.file(bodyFile).text();
    expect(await processInput(createInput(command, repoRoot))).toBeNull();
    expect(await Bun.file(bodyFile).text()).toBe(corrected);
  });

  it("combines a test-count and a backticked SHA into one deny", async () => {
    const bodyFile = join(tempDir, "body.md");
    await Bun.write(bodyFile, `Builds on \`${headSha}\`.\n\nAdded 5 tests`);
    const result = await processInput(
      createInput(`gh pr create --body-file ${bodyFile}`, repoRoot),
    );
    expect(getPermissionDecision(result)).toBe("deny");
    const reason = getDenyReason(result);
    expect(reason).toContain("- Testing section should not mention test counts");
    expect(reason).toContain("- Commit SHAs and issue/MR refs");
  });

  it("warns on the title the command sets", async () => {
    const bodyFile = join(tempDir, "body.md");
    await Bun.write(
      bodyFile,
      "Adds an LRU cache to the resolver.\n\n## Evidence\n\nThe resolver returns the cached entry now.",
    );
    const result = await processInput(
      createInput(
        `gh pr create --title "Add an LRU Cache to the Resolver and Wire It Through" --body-file ${bodyFile}`,
        repoRoot,
      ),
    );
    expect(getAdditionalContext(result)).toContain("characters");
  });

  it("carries the title warning into the deny when the body file is missing", async () => {
    const result = await processInput(
      createInput(
        `gh pr create --title "Add an LRU Cache to the Resolver and Wire It Through" --body-file ${join(tempDir, "missing.md")}`,
        repoRoot,
      ),
    );
    expect(getPermissionDecision(result)).toBe("deny");
    expect(getDenyReason(result)).toContain("none of the body checks ran");
    expect(getDenyReason(result)).toContain("characters");
  });

  it("stays silent on a title-only command with a clean title", async () => {
    const result = await processInput(
      createInput('gh pr edit 12 --title "Add an LRU Cache"', repoRoot),
    );
    expect(result).toBeNull();
  });

  it("carries warnings inside the deny instead of a separate warn", async () => {
    const bodyFile = join(tempDir, "body.md");
    await Bun.write(bodyFile, "Added 5 tests.\n\n- **src/cache.ts**: adds a cache");
    const result = await processInput(
      createInput(`gh pr create --body-file ${bodyFile}`, repoRoot),
    );
    expect(getPermissionDecision(result)).toBe("deny");
    expect(getAdditionalContext(result)).toBeUndefined();
    expect(getDenyReason(result)).toContain("Also worth addressing in the same edit:");
  });
});
