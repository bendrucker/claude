import { describe, expect, test } from "bun:test";
import { homedir } from "node:os";
import { join } from "node:path";
import { fetchModels, isUnavailableModel, modelCandidates } from "./models";

// Free: listing models bills nothing, and Copilot rejects an unavailable model before inference.
const token = Bun.spawnSync(["gh", "auth", "token"]).stdout.toString().trim();

// CI's token has no Copilot seat and the runner has no copilot CLI.
const ready = process.env.GITHUB_ACTIONS !== "true" && Bun.which("copilot") !== null;

describe.skipIf(!ready)("against this account", () => {
  test("terra and luna each resolve to a usable model", async () => {
    const list = await fetchModels("https://api.individual.githubcopilot.com", token);
    for (const family of ["terra", "luna"]) {
      expect(modelCandidates(family, list).length).toBeGreaterThan(0);
    }
  });

  test("copilot rejects a model the account lacks in the shape the fallback matches, for 0 credits", async () => {
    const child = Bun.spawn(
      [
        "copilot",
        "--model",
        "gpt-1-terra",
        "--max-ai-credits",
        "30",
        "--disable-builtin-mcps",
        "--no-ask-user",
        "--no-custom-instructions",
      ],
      {
        cwd: "/",
        env: {
          ...process.env,
          HOME: join(homedir(), ".cache", "claude", "copilot-home"),
          COPILOT_GITHUB_TOKEN: token,
        },
        stdin: Buffer.from("say hi"),
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    const output = stdout + stderr;
    expect(exitCode).not.toBe(0);
    expect(isUnavailableModel(output)).toBe(true);
    expect(output).toMatch(/AI Credits\s+0\b/);
  }, 60_000);
});
