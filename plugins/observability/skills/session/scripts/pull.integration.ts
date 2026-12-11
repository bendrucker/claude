import { afterEach, beforeEach, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { z } from "zod";
import { getDb } from "./db";

setDefaultTimeout(30_000);

const corpusFile = join(
  import.meta.dirname,
  "..",
  "fixtures",
  "sessions",
  "-Users-test-project",
  "basic.jsonl",
);

let tmpDir: string;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "pull-integration-"));
});

afterEach(async () => {
  await rm(tmpDir, { recursive: true, force: true });
});

// Replaces ssh: drops the host and runs the remote command locally, as ssh
// joins its arguments into one shell command. Real rsync runs on both ends.
async function localShell(): Promise<string> {
  const path = join(tmpDir, "local-ssh");
  await Bun.write(path, '#!/bin/sh\nshift\nexec sh -c "$*"\n');
  await $`chmod +x ${path}`.quiet();
  return path;
}

test("session-index-pull rsyncs a remote corpus with mtimes kept and indexes it", async () => {
  const remote = join(tmpDir, "remote", "projects");
  const imports = join(tmpDir, "imports");
  const dataDir = join(tmpDir, "data");
  const project = join(remote, "-Users-test-project");
  await mkdir(project, { recursive: true });
  await Bun.write(join(project, "basic.jsonl"), Bun.file(corpusFile));
  await $`env touch -t 202601020304.05 ${join(project, "basic.jsonl")}`.quiet();
  const mtime = Bun.file(join(project, "basic.jsonl")).lastModified;

  const manifest = {
    host: "box",
    source: `box.example:${remote}/`,
    imported_at: "2026-01-01T00:00:00Z",
    policy: { block_egress: true },
  };
  await Bun.write(join(imports, "box", "manifest.json"), JSON.stringify(manifest));

  const proc = Bun.spawn(
    [join(import.meta.dirname, "..", "..", "..", "bin", "session-index-pull"), "--host", "box"],
    {
      env: {
        ...process.env,
        NODE_ENV: "production",
        RSYNC_RSH: await localShell(),
        CLAUDE_SESSION_INDEX_DIR: dataDir,
        CLAUDE_PROJECTS_DIR: join(tmpDir, "local"),
        CLAUDE_SESSION_IMPORTS_DIR: imports,
        CLAUDE_CONFIG_DIR: join(tmpDir, "config"),
        CLAUDE_CODE_SESSION_ID: "",
      },
      stderr: "pipe",
    },
  );
  const [stderr, exitCode] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
  expect(stderr).toBe("box: synced\n");
  expect(exitCode).toBe(0);

  const copied = join(imports, "box", "projects", "-Users-test-project", "basic.jsonl");
  expect(Bun.file(copied).lastModified).toBe(mtime);
  const db = await getDb(dataDir);
  try {
    const rows = await db.query(
      "SELECT count(*)::INT AS n FROM raw WHERE host = 'box'",
      z.object({ n: z.number() }),
    );
    expect(rows[0]?.n).toBeGreaterThan(0);
  } finally {
    db.close();
  }
});
