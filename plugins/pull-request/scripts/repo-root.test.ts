import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NO_REPO, repoRoot } from "./repo-root";

const outside = mkdtempSync(join(tmpdir(), "no-repo-"));

describe("repoRoot", () => {
  test("is null outside a checkout", () => {
    expect(repoRoot(outside)).toBeNull();
  });

  test("names the top level inside one", () => {
    expect(repoRoot(import.meta.dirname)).not.toBeNull();
  });
});

// A context injection that exits non-zero stops the skill from loading.
describe.each(["git-context.ts", "pr-template.ts", "contributing.ts"])(
  "%s outside a repo",
  (script) => {
    test("exits 0", () => {
      const result = Bun.spawnSync(["bun", join(import.meta.dirname, script)], { cwd: outside });
      expect(result.exitCode).toBe(0);
      if (script === "git-context.ts") {
        expect(result.stdout.toString().trim()).toBe(NO_REPO);
      }
    });
  },
);
