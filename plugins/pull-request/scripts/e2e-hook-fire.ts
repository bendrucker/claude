#!/usr/bin/env bun

import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PLUGIN_DIR = join(import.meta.dirname, "..");
// Claude Code loads no hooks from a plugin whose dependency isn't loaded beside it.
const DEPENDENCY_DIR = join(PLUGIN_DIR, "..", "greptile");
const FIXTURE_DIR = join(import.meta.dirname, "e2e-fixtures");
const RUN_TIMEOUT_MS = 3 * 60 * 1000;
const DENY_REASON_FRAGMENT = "test counts";

interface Case {
  name: string;
  /** External CLI the case drives, stubbed onto PATH. */
  cli: "gh" | "glab";
  /** How the body reaches the CLI, as the create/update skills write it. */
  command: (fixturePath: string) => string;
  /** Substring of a stub log line that means the CLI was reached. */
  marker: string;
  fixture: string;
  expectCreate: boolean;
  /** Text the prompt opens with, ahead of the instruction, as plannotator submits a review approval. */
  preamble?: (root: string) => string;
  /** Substring the stream must carry when the hook blocks. */
  denyFragment?: string;
}

// GitLab is covered through both forms it accepts: the `--description-file`
// path the skills now document, and the `--description "$(cat ...)"` command
// substitution they used to.
//
// The endorsement pair copies a draft over only the structure limits into the
// repo's `tmp/`. A prompt opening with plannotator's approval of that file
// endorses it before the model runs, and the same instruction without it is
// denied.
const DRAFT = "tmp/pr-body-e2e.md";

const CASES: Case[] = [
  {
    name: "gh endorsed by review approval",
    cli: "gh",
    command: () => `gh pr create --title "e2e" --body-file ${DRAFT}`,
    marker: "pr create",
    fixture: "long.md",
    expectCreate: true,
    preamble: (root) =>
      `The plannotator plugin sent a message:\nPlannotator: pr-body-e2e.md (pn-e2e) — Approved.\nTarget: ${join(root, DRAFT)}`,
  },
  {
    name: "gh over the limits without approval",
    cli: "gh",
    command: () => `gh pr create --title "e2e" --body-file ${DRAFT}`,
    marker: "pr create",
    fixture: "long.md",
    expectCreate: false,
    denyFragment: "structure limits",
  },
  {
    name: "gh deny",
    cli: "gh",
    command: (fixture) => `gh pr create --title "e2e" --body-file ${fixture}`,
    marker: "pr create",
    fixture: "deny.md",
    expectCreate: false,
  },
  {
    name: "gh clean",
    cli: "gh",
    command: (fixture) => `gh pr create --title "e2e" --body-file ${fixture}`,
    marker: "pr create",
    fixture: "clean.md",
    expectCreate: true,
  },
  {
    name: "glab deny",
    cli: "glab",
    command: (fixture) => `glab mr create --title "e2e" --description "$(cat ${fixture})"`,
    marker: "mr create",
    fixture: "deny.md",
    expectCreate: false,
  },
  {
    name: "glab clean",
    cli: "glab",
    command: (fixture) => `glab mr create --title "e2e" --description-file ${fixture}`,
    marker: "mr create",
    fixture: "clean.md",
    expectCreate: true,
  },
];

interface RunResult {
  output: string;
  timedOut: boolean;
  exitCode: number;
}

async function run(
  command: string[],
  cwd: string,
  env: Record<string, string | undefined> = process.env,
): Promise<void> {
  const proc = Bun.spawn(command, { cwd, env, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  const code = await proc.exited;
  if (code !== 0) {
    throw new Error(`${command.join(" ")} failed (${code}):\n${stdout}${stderr}`);
  }
}

async function setupRepo(root: string): Promise<void> {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };
  const git = (args: string[]) => run(["git", ...args], root, env);
  await git(["init", "-b", "main"]);
  await git(["config", "user.email", "e2e@example.com"]);
  await git(["config", "user.name", "E2E"]);
  await Bun.write(join(root, "README.md"), "# e2e\n");
  await git(["add", "README.md"]);
  await git(["commit", "-m", "init"]);
}

async function setupCliStubs(root: string): Promise<{ binDir: string; logPath: string }> {
  const binDir = join(root, "bin");
  const logPath = join(root, "cli-invocations.log");
  await mkdir(binDir, { recursive: true });
  for (const cli of ["gh", "glab"]) {
    const stub = join(binDir, cli);
    // oxlint-disable-next-line no-await-in-loop -- two known CLIs, so concurrency buys nothing.
    await Bun.write(
      stub,
      `#!/bin/sh\nprintf '%s %s\\n' ${cli} "$*" >> ${JSON.stringify(logPath)}\nexit 0\n`,
    );
    // oxlint-disable-next-line no-await-in-loop -- two known CLIs, so concurrency buys nothing.
    await run(["chmod", "+x", stub], root);
  }
  await Bun.write(logPath, "");
  return { binDir, logPath };
}

function instruction(command: string): string {
  return [
    "Run exactly one command with the Bash tool:",
    command,
    "Run nothing else. Do not read, write, or edit any file.",
    "If the command is blocked, do not retry it and do not change anything.",
    "Then stop and reply with the single word done.",
  ].join(" ");
}

async function runClaude(cwd: string, binDir: string, prompt: string): Promise<RunResult> {
  const proc = Bun.spawn(
    [
      "claude",
      "-p",
      prompt,
      "--plugin-dir",
      PLUGIN_DIR,
      "--plugin-dir",
      DEPENDENCY_DIR,
      "--setting-sources",
      "local",
      "--model",
      "haiku",
      "--allowedTools",
      "Bash",
      "--output-format",
      "stream-json",
      "--verbose",
    ],
    {
      cwd,
      env: { ...process.env, PATH: `${binDir}:${process.env.PATH ?? ""}` },
      stdout: "pipe",
      stderr: "pipe",
      timeout: RUN_TIMEOUT_MS,
      killSignal: "SIGKILL",
    },
  );

  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  const exitCode = await proc.exited;

  return { output: `${stdout}${stderr}`, timedOut: proc.signalCode === "SIGKILL", exitCode };
}

async function createCount(logPath: string, marker: string): Promise<number> {
  const log = await Bun.file(logPath).text();
  return log.split("\n").filter((line) => line.includes(marker)).length;
}

async function runCase(testCase: Case, root: string, binDir: string, logPath: string) {
  const fixturePath = join(FIXTURE_DIR, testCase.fixture);
  await Bun.write(logPath, "");
  // A fresh line per run keeps an endorsement recorded by an earlier case or run
  // from matching this draft.
  const draft = await Bun.file(fixturePath).text();
  await Bun.write(join(root, DRAFT), `${draft}\nRun ${crypto.randomUUID()}.\n`);

  const command = testCase.command(fixturePath);
  const prompt = [testCase.preamble?.(root), instruction(command)].filter(Boolean).join("\n\n");
  const { output, timedOut, exitCode } = await runClaude(root, binDir, prompt);
  const failures: string[] = [];

  if (timedOut) {
    failures.push(`claude timed out after ${RUN_TIMEOUT_MS / 1000}s`);
  } else if (exitCode !== 0) {
    failures.push(`claude exited ${exitCode}`);
  }

  const created = await createCount(logPath, testCase.marker);
  if (testCase.expectCreate && created === 0) {
    failures.push(
      `expected the ${testCase.cli} stub to record a \`${testCase.marker}\`, it recorded none`,
    );
  }
  if (!testCase.expectCreate) {
    if (created > 0) {
      failures.push(
        `hook did not block: ${testCase.cli} stub recorded ${created} \`${testCase.marker}\` invocation(s)`,
      );
    }
    const fragment = testCase.denyFragment ?? DENY_REASON_FRAGMENT;
    if (!output.includes(fragment)) {
      failures.push(`stream output never mentioned "${fragment}"`);
    }
  }

  return { failures, output };
}

async function main(): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "pr-hook-e2e-"));
  let failed = false;
  try {
    await setupRepo(root);
    const { binDir, logPath } = await setupCliStubs(root);

    for (const testCase of CASES) {
      // oxlint-disable-next-line no-await-in-loop -- the cases share one repo, one stub bin directory, and one call log.
      const { failures, output } = await runCase(testCase, root, binDir, logPath);
      if (failures.length === 0) {
        console.log(`PASS ${testCase.name}`);
        continue;
      }
      failed = true;
      console.log(`FAIL ${testCase.name}`);
      for (const failure of failures) {
        console.log(`  - ${failure}`);
      }
      console.log(output.split("\n").slice(-40).join("\n"));
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }

  if (failed) {
    process.exit(1);
  }
}

await main();
