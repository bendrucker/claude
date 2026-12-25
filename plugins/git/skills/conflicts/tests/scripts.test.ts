import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { $ } from "bun";
import { z } from "zod";
import { createConflictFixture } from "./fixtures/setup";
import type { Fixture } from "./fixtures/setup";

const scriptsDir = join(import.meta.dirname, "..", "scripts");

describe("conflicts scripts", () => {
  let fixture: Fixture;

  beforeAll(async () => {
    fixture = await createConflictFixture();
  });

  afterAll(async () => {
    await fixture.cleanup();
  });

  describe("check-markers.ts", () => {
    const hookInput = JSON.stringify({
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command: "git commit" },
    });

    const Denial = z.object({
      hookSpecificOutput: z.looseObject({
        permissionDecision: z.string(),
        permissionDecisionReason: z.string(),
      }),
    });

    test("outputs deny JSON when markers in staged files", async () => {
      await $`git add file.txt`.cwd(fixture.path).quiet();

      const result = await $`echo ${hookInput} | bun ${join(scriptsDir, "check-markers.ts")}`
        .cwd(fixture.path)
        .text();

      const { hookSpecificOutput } = Denial.parse(JSON.parse(result));
      expect(hookSpecificOutput.permissionDecision).toBe("deny");
      expect(hookSpecificOutput.permissionDecisionReason).toContain("Conflict markers");
    });

    test("outputs nothing when no markers", async () => {
      await Bun.write(join(fixture.path, "file.txt"), "resolved content\n");
      await $`git add file.txt`.cwd(fixture.path).quiet();

      const result = await $`echo ${hookInput} | bun ${join(scriptsDir, "check-markers.ts")}`
        .cwd(fixture.path)
        .text();

      expect(result.trim()).toBe("");
    });
  });
});
