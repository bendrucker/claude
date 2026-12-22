import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { z } from "zod";
import {
  compactDatabase,
  deleteHostRows,
  ensureIndex,
  ensureSchema,
  forgetHost,
  getDb,
  invalidateDerived,
  rebuildViews,
  runQuery,
  sessionDbPath,
  STORAGE_VERSION,
} from "./db";
import type { Database } from "./db";
import { dirExists } from "./file-catalog";
import { emit } from "./events";
import { FALLBACK_PATH, renderMap, schemaMap, SurfaceColumns, SURFACES } from "./schema";
import { loadQueryHeaders } from "./query-header";
import { ensureTelemetry } from "./telemetry";
import type { JsonObject } from "../../../json.ts";

async function backdate(target: string) {
  // Bun's shell builtin touch lacks -t, so use the system binary.
  await $`/usr/bin/touch -t 200001010000 ${target}`.quiet();
}

const fixturesDir = join(import.meta.dirname, "..", "fixtures", "sessions");
const resourcesDir = join(import.meta.dirname, "..", "resources");
const plansFixtureDir = join(import.meta.dirname, "..", "fixtures", "plans");
const osqueryFixtureDir = join(import.meta.dirname, "..", "fixtures", "osquery");
// Outside skills/, where a plugin load would register these as the plugin's own skills.
const skillsFixtureDir = join(import.meta.dirname, "..", "..", "..", "fixtures", "skills");

async function loadExtensions(database: Database) {
  // `getenv` exists only in the duckdb CLI, so stub it for the node binding with the
  // proxy variables extensions.sql reads, letting a cold cache install under the sandbox.
  const literal = (name: string) => `'${(process.env[name] ?? "").replaceAll("'", "''")}'`;
  await database.run(
    `CREATE OR REPLACE TEMP MACRO getenv(name) AS
       MAP {'http_proxy': ${literal("http_proxy")}, 'HTTP_PROXY': ${literal("HTTP_PROXY")}}[name]`,
  );
  await database.run(await Bun.file(join(resourcesDir, "extensions.sql")).text());
}

function filterParams(overrides: Record<string, string | null> = {}) {
  return { after_date: null, before_date: null, project: null, host: null, ...overrides };
}

function queryParams(overrides: Record<string, string | null> = {}) {
  return filterParams({ limit: "20", ...overrides });
}

let db: Database;
let tmpDir: string;
let importsDir: string;
let templateDir: string;

// The first `INSTALL ... FROM community` downloads the markdown/yaml extensions over
// the network, which can exceed the default per-test timeout on a cold CI runner.
// Warm the shared extension cache once so the per-test LOAD reads from disk.
beforeAll(async () => {
  const warmDir = mkdtempSync(join(tmpdir(), "session-warm-"));
  const warm = await getDb(warmDir);
  try {
    await loadExtensions(warm);
  } finally {
    warm.close();
    await rm(warmDir, { recursive: true, force: true });
  }

  // Indexing the fixtures from empty dominates each test's setup, so index them once
  // and give every test a copy of the finished index.
  templateDir = mkdtempSync(join(tmpdir(), "session-template-"));
  const templateImports = join(templateDir, "imports");
  mkdirSync(templateImports, { recursive: true });
  const template = await getDb(templateDir);
  try {
    await ensureIndex(template, { projectsDir: fixturesDir, importsDir: templateImports });
  } finally {
    template.close();
  }
}, 120_000);

afterAll(async () => {
  await rm(templateDir, { recursive: true, force: true });
});

async function importFixtureHost(label: string, opts: { source?: string } = {}) {
  const projects = join(importsDir, label, "projects");
  mkdirSync(projects, { recursive: true });
  await $`cp -R ${fixturesDir}/. ${projects}`.quiet();
  await Bun.write(
    join(importsDir, label, "manifest.json"),
    `${JSON.stringify({
      host: label,
      source: opts.source ?? `${label}:.claude/projects/`,
      imported_at: "2026-01-01T00:00:00Z",
      policy: { block_egress: true },
    })}\n`,
  );
}

async function reindex() {
  await ensureIndex(db, { projectsDir: fixturesDir, importsDir });
}

beforeEach(async () => {
  tmpDir = mkdtempSync(join(tmpdir(), "session-test-"));
  importsDir = join(tmpDir, "imports");
  mkdirSync(importsDir, { recursive: true });
  await Bun.write(sessionDbPath(tmpDir), Bun.file(sessionDbPath(templateDir)));
  db = await getDb(tmpDir);
});

afterEach(async () => {
  db.close();
  await rm(tmpDir, { recursive: true, force: true });
});

describe("sessions view", () => {
  it("returns sessions sorted by start time descending", async () => {
    const rows = await db.query(
      "SELECT * FROM sessions ORDER BY start_time DESC",
      z.object({ start_time: z.date() }),
    );
    expect(rows.length).toBeGreaterThan(0);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i - 1]!.start_time >= rows[i]!.start_time).toBe(true);
    }
  });

  it("prefers a custom title over the generated ones, taking the last one written", async () => {
    const rows = await db.query(
      "SELECT label, label_source FROM sessions WHERE session_id = 'labeled-session'",
      z.object({ label: z.string(), label_source: z.string() }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.label).toBe("db-pool-sizing-final");
    expect(rows[0]?.label_source).toBe("custom-title");
  });

  it("falls back to the generated title, and leaves an untitled session null", async () => {
    const rows = await db.query(
      "SELECT session_id, label FROM sessions WHERE session_id IN ('ai-titled-session', 'unlabeled-session') ORDER BY session_id",
      z.object({ session_id: z.string(), label: z.string().nullable() }),
    );
    expect(rows).toEqual([
      { session_id: "ai-titled-session", label: "Retry budget for the ingest worker" },
      { session_id: "unlabeled-session", label: null },
    ]);
  });

  it("includes project metadata", async () => {
    const rows = await db.query(
      "SELECT project_path, git_branch FROM sessions WHERE session_id = 'basic-session'",
      z.object({ project_path: z.string(), git_branch: z.string() }),
    );
    expect(rows[0]?.project_path).toBe("/Users/test/project");
    expect(rows[0]?.git_branch).toBe("main");
  });

  it("takes the earliest entrypoint", async () => {
    const rows = await db.query(
      "SELECT session_id, entrypoint FROM sessions WHERE session_id IN ('plan-session', 'ship-session', 'basic-session') ORDER BY session_id",
      z.object({ session_id: z.string(), entrypoint: z.string().nullable() }),
    );
    expect(rows).toEqual([
      { session_id: "basic-session", entrypoint: null },
      { session_id: "plan-session", entrypoint: "claude-desktop" },
      { session_id: "ship-session", entrypoint: "remote_desktop" },
    ]);
  });
});

describe("search", () => {
  it("returns empty for non-matching query", async () => {
    const rows = await runQuery(db, "search", z.unknown(), {
      ...queryParams({ limit: "10" }),
      query: "zzzznonexistentzzzz",
    });
    expect(rows).toHaveLength(0);
  });

  it("filters by project", async () => {
    const rows = await runQuery(db, "search", z.object({ project_path: z.string() }), {
      ...queryParams({ project: "webapp", limit: "10" }),
      query: "authentication",
    });
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.project_path).toContain("webapp");
    }
  });

  it("respects limit", async () => {
    const rows = await runQuery(db, "search", z.unknown(), {
      query: "the",
      ...queryParams({ limit: "2" }),
    });
    expect(rows.length).toBeLessThanOrEqual(2);
  });

  it("matches a session label that appears nowhere in the transcript", async () => {
    const rows = await runQuery(db, "search", z.object({ session_id: z.string() }), {
      ...queryParams({ limit: "10" }),
      query: "db-pool-sizing-final",
    });
    expect(rows.map((r) => r.session_id)).toEqual(["labeled-session"]);
  });

  it("ranks the session matching every term first, then partial matches by score", async () => {
    const rows = await runQuery(
      db,
      "search",
      z.object({ session_id: z.string(), score: z.number(), matched_terms: z.bigint() }),
      { ...queryParams({ limit: "10" }), query: "retry policy" },
    );
    expect(rows[0]).toMatchObject({
      session_id: "plan-approve-variant-session",
      matched_terms: 2n,
    });
    const scores = rows.map((r) => r.score);
    expect(scores).toEqual(scores.toSorted((a, b) => b - a));
  });

  it("keeps a quoted query whole", async () => {
    const rows = await runQuery(db, "search", z.object({ session_id: z.string() }), {
      ...queryParams({ limit: "10" }),
      query: '"retry budget"',
    });
    expect(rows.map((r) => r.session_id)).toEqual(["ai-titled-session"]);
  });

  const Hit = z.object({ session_id: z.string(), matched_surfaces: z.array(z.string()) });

  it.each([
    ["zebrafinch", "tool_input"],
    ["dictation-recordings", "tool_input"],
    ["readpathtoken", "tool_input"],
    ["aardvarkoutput", "tool_output"],
    ["arrayoutputtoken", "tool_output"],
    ["quokkathink", "thinking"],
    ["queuedprompttoken", "queued_prompt"],
  ])("matches %s on its %s surface", async (query, surface) => {
    const rows = await runQuery(db, "search", Hit, { ...queryParams({ limit: "10" }), query });
    expect(rows).toEqual([{ session_id: "search-surfaces-session", matched_surfaces: [surface] }]);
  });

  it("ranks a prose match above the same match in tool output", async () => {
    const score = async (query: string) => {
      const rows = await runQuery(db, "search", z.object({ score: z.number() }), {
        ...queryParams({ limit: "10" }),
        query,
      });
      return rows[0]?.score ?? 0;
    };
    expect(await score("prosetoken")).toBeGreaterThan(await score("aardvarkoutput"));
  });

  it.each([
    "readcontenttoken",
    "writecontenttoken",
    "tasknotiftoken",
    "skillbodytoken",
    "subagentprosetoken",
    "subagentcmdtoken",
    "pastcaptoken",
  ])("leaves %s out", async (query) => {
    const rows = await runQuery(db, "search", z.unknown(), {
      ...queryParams({ limit: "10" }),
      query,
    });
    expect(rows).toHaveLength(0);
  });
});

describe("stats", () => {
  it("sorts by uses descending", async () => {
    const rows = await runQuery(db, "stats", z.object({ uses: z.bigint() }), filterParams());
    const uses = rows.map((row) => Number(row.uses));
    expect(uses).toEqual(uses.toSorted((a, b) => b - a));
  });

  it("includes non-zero error_rate_pct for tools with errors", async () => {
    const rows = await runQuery(
      db,
      "stats",
      z.object({ tool_name: z.string(), errors: z.bigint(), error_rate_pct: z.number() }),
      filterParams(),
    );
    const withErrors = rows.filter((r) => r.errors > 0);
    expect(withErrors.length).toBeGreaterThan(0);
    for (const row of withErrors) {
      expect(row.error_rate_pct).toBeGreaterThan(0);
    }
  });
});

describe("tool-failure-rates query", () => {
  const FailureRow = z.object({
    tool_name: z.string(),
    calls: z.bigint(),
    failures: z.bigint(),
    failure_pct: z.number(),
    signature: z.string(),
    errors: z.bigint(),
    sessions: z.bigint(),
    agent_threads: z.bigint(),
    first_seen: z.date(),
    last_seen: z.date(),
  });

  async function rates(tool: string, overrides: Record<string, string | null> = {}) {
    const rows = await runQuery(
      db,
      "tool-failure-rates",
      FailureRow,
      filterParams({ min_calls: "1", limit: null, ...overrides }),
    );
    return rows.filter((r) => r.tool_name === tool);
  }

  it("rates failures over calls that ran, leaving denials out of both", async () => {
    const [row] = await rates("EnterWorktree");
    expect(row).toMatchObject({ calls: 5n, failures: 4n });
    expect(row?.failure_pct).toBe(80);
  });

  it("leaves out a plan redirect whose rejection carries no denial kind", async () => {
    expect(await rates("ExitPlanMode")).toEqual([]);
  });

  it("collapses paths, ids, and the tool_use_error wrapper into one signature", async () => {
    const rows = await rates("EnterWorktree");
    expect(rows.map((r) => r.signature)).toEqual([
      "Cannot enter worktree: <path> does not exist (agent <id>)",
      "Already in a worktree session.",
    ]);
  });

  it("counts a subagent as its own thread and dates each signature", async () => {
    const [row] = await rates("EnterWorktree");
    expect(row).toMatchObject({ errors: 3n, sessions: 1n, agent_threads: 2n });
    expect(row?.first_seen.toISOString()).toBe("2024-01-22T10:03:00.000Z");
    expect(row?.last_seen.toISOString()).toBe("2024-01-22T10:10:01.000Z");
  });

  it("drops a tool below the call floor and caps signatures per tool", async () => {
    expect(await rates("Glob")).toHaveLength(1);
    expect(await rates("Glob", { min_calls: "2" })).toEqual([]);
    expect(await rates("EnterWorktree", { limit: "1" })).toHaveLength(1);
  });
});

describe("system_events", () => {
  it("codes an API error by its HTTP status, or its connection error when it has none", async () => {
    const rows = await db.query(
      "SELECT uuid, error_code FROM system_events WHERE error_code IS NOT NULL ORDER BY uuid",
      z.object({ uuid: z.string(), error_code: z.string() }),
    );
    expect(rows).toEqual([
      { uuid: "ha-1", error_code: "429" },
      { uuid: "hk-13", error_code: "ECONNRESET" },
    ]);
  });
});

describe("permission_requests", () => {
  it("reports every denial kind, not just the ones the result string names", async () => {
    const rows = await db.query(
      "SELECT tool_id, denial_kind, kind_source FROM permission_requests WHERE session_id = 'denials-session' ORDER BY tool_id",
      z.object({ tool_id: z.string(), denial_kind: z.string(), kind_source: z.string() }),
    );
    expect(rows).toEqual([
      { tool_id: "deny-tool-1", denial_kind: "user-rejected", kind_source: "field" },
      { tool_id: "deny-tool-2", denial_kind: "permission-rule", kind_source: "field" },
      { tool_id: "deny-tool-3", denial_kind: "automode-blocked", kind_source: "field" },
      { tool_id: "deny-tool-4", denial_kind: "automode-unavailable", kind_source: "field" },
      { tool_id: "deny-tool-5", denial_kind: "user-rejected", kind_source: "result-string" },
    ]);
  });

  it("returns rejected tool calls with tool details", async () => {
    const rows = await db.query(
      "SELECT * FROM permission_requests WHERE session_id = 'tools-session'",
      z.object({ tool_name: z.string(), tool_id: z.string(), session_id: z.string() }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tool_name).toBe("Bash");
    expect(rows[0]?.tool_id).toBe("tool-1");
    expect(rows[0]?.session_id).toBe("tools-session");
  });

  it("counts a rejection the harness marked but the result string does not name", async () => {
    const rows = await db.query(
      "SELECT error_type, denial_kind FROM tool_errors WHERE tool_id = 'deny-tool-1'",
      z.object({ error_type: z.string(), denial_kind: z.string() }),
    );
    expect(rows).toEqual([{ error_type: "rejection", denial_kind: "user-rejected" }]);
  });

  it("leaves a permission-rule denial as a failure so hook_denies still recovers it", async () => {
    const rows = await db.query(
      "SELECT error_type, denial_kind FROM tool_errors WHERE tool_id = 'deny-tool-2'",
      z.object({ error_type: z.string(), denial_kind: z.string() }),
    );
    expect(rows).toEqual([{ error_type: "failure", denial_kind: "permission-rule" }]);
  });
});

describe("sandbox_bypasses", () => {
  it("returns sandbox bypass calls", async () => {
    const rows = await db.query(
      "SELECT * FROM sandbox_bypasses",
      z.object({
        command: z.string(),
        description: z.string(),
        tool_id: z.string(),
        session_id: z.string(),
      }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.command).toContain("osascript");
    expect(rows[0]?.description).toBe("Query Things via JXA");
    expect(rows[0]?.session_id).toBe("tools-session");
  });

  it("links to the prior failed sandboxed call", async () => {
    const rows = await db.query(
      "SELECT retried_tool_id, retried_error FROM sandbox_bypasses",
      z.object({ retried_tool_id: z.string().nullable(), retried_error: z.string().nullable() }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.retried_tool_id).toBe("tool-4a");
    expect(rows[0]?.retried_error).toContain("Connection Invalid");
  });
});

describe("permissions query", () => {
  it("returns permission requests with filters", async () => {
    const rows = await runQuery(
      db,
      "permissions",
      z.object({ tool_name: z.string(), target: z.string().nullable() }),
      queryParams({ project: "api", limit: "100" }),
    );
    expect(rows.some((r) => r.tool_name === "Bash" && r.target?.includes("npm test"))).toBe(true);
  });

  it("filters to one denial kind", async () => {
    const rows = await runQuery(
      db,
      "permissions",
      z.object({ denial_kind: z.string() }),
      queryParams({ denial_kind: "automode-blocked", limit: "100" }),
    );
    expect(rows.map((r) => r.denial_kind)).toEqual(["automode-blocked"]);
  });

  it("filters by project", async () => {
    const rows = await runQuery(
      db,
      "permissions",
      z.object({ tool_name: z.string() }),
      queryParams({ project: "nonexistent" }),
    );
    expect(rows).toHaveLength(0);
  });
});

describe("incremental refresh", () => {
  it("produces no duplicates on repeated indexing", async () => {
    const before = await db.query(
      "SELECT * FROM sessions ORDER BY session_id",
      z.object({ session_id: z.string() }),
    );
    await reindex();
    const after = await db.query(
      "SELECT * FROM sessions ORDER BY session_id",
      z.object({ session_id: z.string() }),
    );
    expect(after).toEqual(before);
  });
});

describe("sessions without message container/type/id", () => {
  it("indexes alongside sessions that have them", async () => {
    const rows = await db.query(
      "SELECT session_id, project_path FROM sessions WHERE session_id = 'no-container-session'",
      z.object({ session_id: z.string(), project_path: z.string() }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.project_path).toBe("/Users/test/project");
  });
});

describe("malformed JSONL", () => {
  it("imports valid messages from files with invalid lines", async () => {
    const rows = await db.query(
      "SELECT user_messages, assistant_messages FROM sessions WHERE session_id = 'malformed-session'",
      z.object({ user_messages: z.bigint(), assistant_messages: z.bigint() }),
    );
    expect(rows).toHaveLength(1);
    expect(Number(rows[0]?.user_messages)).toBe(1);
    expect(Number(rows[0]?.assistant_messages)).toBe(1);
  });

  // Past twice DuckDB's 16 MiB maximum_object_size default, which fails the file even
  // under ignore_errors. Written at test time rather than committed as a fixture.
  it("imports a line longer than the reader's default buffer", async () => {
    const projects = join(tmpDir, "oversized", "projects");
    const project = join(projects, "-Users-test-oversized");
    mkdirSync(project, { recursive: true });
    const record = (fields: JsonObject) =>
      JSON.stringify({
        sessionId: "oversized-session",
        timestamp: "2026-01-01T00:00:00Z",
        ...fields,
      });
    const big = "x".repeat(40 * 1024 * 1024);
    await Bun.write(
      join(project, "oversized.jsonl"),
      `${[
        record({ type: "custom-title", customTitle: "before" }),
        record({ type: "attachment", attachment: { type: "oversized", content: big } }),
        record({ type: "custom-title", customTitle: "after" }),
      ].join("\n")}\n`,
    );
    await ensureIndex(db, { projectsDir: projects, importsDir });
    const rows = await db.query(
      `SELECT source_line, length(data::VARCHAR) AS bytes FROM raw
       WHERE session_id = 'oversized-session' ORDER BY source_line`,
      z.object({ source_line: z.bigint(), bytes: z.bigint() }),
    );
    expect(rows.map((r) => Number(r.source_line))).toEqual([1, 2, 3]);
    expect(Number(rows[1]?.bytes)).toBeGreaterThan(big.length);
  }, 60_000);
});

describe("type drift across imports", () => {
  it("absorbs heterogeneous nested shapes via the `data` JSON column", async () => {
    const drifted = JSON.stringify({
      type: "assistant",
      sessionId: "drift-session",
      cwd: "/Users/test/project",
      timestamp: "2024-01-15T10:00:00.000Z",
      message: {
        role: "assistant",
        content: [{ type: "text", text: "drifted" }],
        usage: { input_tokens: 1, output_tokens: 1 },
        stop_sequence: { nested: "object" },
      },
    });
    await db.run(
      `INSERT INTO raw (session_id, type, project_path, timestamp, data)
                  VALUES ('drift-session', 'assistant', '/Users/test/project',
                          '2024-01-15T10:00:00'::TIMESTAMP, $line::JSON)`,
      {
        line: drifted,
      },
    );
    await db.run("DELETE FROM indexed_files");

    await reindex();

    const [typeRow] = await db.query(
      "SELECT data_type FROM information_schema.columns WHERE table_name = 'raw' AND column_name = 'data'",
      z.object({ data_type: z.string() }),
    );
    expect(typeRow?.data_type).toBe("JSON");

    const rows = await db.query(
      "SELECT session_id FROM sessions ORDER BY session_id",
      z.object({ session_id: z.string() }),
    );
    expect(rows.length).toBeGreaterThan(0);
  });
});

describe("discovery", () => {
  it("describes messages with the expected pinned columns", async () => {
    const rows = await db.query("DESCRIBE messages", z.object({ column_name: z.string() }));
    const cols = new Set(rows.map((r) => r.column_name));
    const pinned = [
      "session_id",
      "type",
      "project_path",
      "git_branch",
      "is_meta",
      "is_sidechain",
      "duration_ms",
      "timestamp",
      "input_tokens",
      "output_tokens",
      "source_file",
      "source_line",
      "data",
      "content_text",
      "prompt_source",
      "interrupted_message_id",
    ];
    expect(pinned.filter((col) => !cols.has(col))).toEqual([]);
    expect(cols.has("summary")).toBe(false);
  });
});

describe("text_content view", () => {
  it("excludes tool_use and tool_result content items", async () => {
    const rows = await db.query(
      "SELECT COUNT(*) AS n FROM text_content WHERE raw_text ILIKE '%tool_use%' OR raw_text ILIKE '%tool_result%'",
      z.object({ n: z.bigint() }),
    );
    const toolRows = await db.query(
      "SELECT COUNT(*) AS n FROM content_items WHERE type IN ('tool_use', 'tool_result')",
      z.object({ n: z.bigint() }),
    );
    expect(toolRows[0]!.n).toBeGreaterThan(0n);
    expect(rows[0]!.n).toBe(0n);
  });

  it("reads a typed prompt once, even when resume replays its line", async () => {
    await importFixtureHost("replay");
    const target = join(importsDir, "replay", "projects", "-Users-test-project", "replay.jsonl");
    const prompt = `${JSON.stringify({
      type: "user",
      sessionId: "replay-session",
      cwd: "/Users/test/project",
      timestamp: "2024-03-01T10:00:00.000Z",
      uuid: "replay-prompt",
      message: { role: "user", content: "replayed prompt text" },
    })}\n`;
    await Bun.write(target, prompt + prompt);
    await reindex();

    const rows = await db.query(
      "SELECT role, is_system FROM text_content WHERE raw_text = 'replayed prompt text'",
      z.object({ role: z.string(), is_system: z.boolean() }),
    );
    expect(rows).toEqual([{ role: "user", is_system: false }]);
  });

  it("filters out empty text items", async () => {
    const rows = await db.query(
      "SELECT COUNT(*) AS n FROM text_content WHERE raw_text IS NULL OR length(trim(raw_text)) = 0",
      z.object({ n: z.bigint() }),
    );
    expect(rows[0]!.n).toBe(0n);
  });

  it("populates role from the parent message", async () => {
    const rows = await db.query(
      "SELECT DISTINCT role FROM text_content ORDER BY role",
      z.object({ role: z.string() }),
    );
    expect(rows.map((r) => r.role)).toEqual(["assistant", "user"]);
  });

  it("populates model on assistant rows and leaves it null on user rows", async () => {
    const assistant = await db.query(
      "SELECT model FROM text_content WHERE role = 'assistant' AND session_id = 'trope-session' LIMIT 1",
      z.object({ model: z.string().nullable() }),
    );
    expect(assistant[0]?.model).toContain("claude");

    const user = await db.query(
      "SELECT COUNT(*) AS n FROM text_content WHERE role = 'user' AND model IS NOT NULL",
      z.object({ n: z.bigint() }),
    );
    expect(user[0]!.n).toBe(0n);
  });

  it("strips fenced code blocks from text but preserves raw_text", async () => {
    const rows = await db.query(
      "SELECT text, raw_text FROM text_content WHERE session_id = 'trope-session' AND raw_text ILIKE '%```%' LIMIT 1",
      z.object({ text: z.string(), raw_text: z.string() }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.raw_text).toContain("```");
    expect(rows[0]!.text).not.toContain("```");
    expect(rows[0]!.text).not.toContain("function authenticate");
  });

  it("strips inline backtick code from text", async () => {
    const rows = await db.query(
      "SELECT text, raw_text FROM text_content WHERE session_id = 'trope-session' AND raw_text ILIKE '%`authenticate()`%' LIMIT 1",
      z.object({ text: z.string(), raw_text: z.string() }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.raw_text).toContain("`authenticate()`");
    expect(rows[0]!.text).not.toContain("`authenticate()`");
    expect(rows[0]!.text).not.toContain("authenticate()");
  });

  it("retains source_file and source_line for traceability", async () => {
    const rows = await db.query(
      "SELECT source_file, source_line FROM text_content WHERE session_id = 'trope-session' LIMIT 1",
      z.object({ source_file: z.string(), source_line: z.bigint() }),
    );
    expect(rows[0]!.source_file).toContain("trope.jsonl");
    expect(Number(rows[0]!.source_line)).toBeGreaterThan(0);
  });
});

describe("text-export query", () => {
  function exportParams(overrides: Record<string, string | null> = {}) {
    return {
      role: null,
      model: null,
      after_date: null,
      before_date: null,
      project: null,
      min_chars: null,
      host: null,
      ...overrides,
    };
  }

  it("returns rows filtered by role", async () => {
    const rows = await runQuery(
      db,
      "text-export",
      z.object({ role: z.string() }),
      exportParams({ role: "user" }),
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.role).toBe("user");
    }
  });

  it("filters by model glob", async () => {
    const rows = await runQuery(
      db,
      "text-export",
      z.object({ model: z.string() }),
      exportParams({ model: "claude-opus-*" }),
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.model).toContain("opus");
    }
  });

  it("filters by min_chars on cleaned text", async () => {
    const rows = await runQuery(
      db,
      "text-export",
      z.object({ text: z.string() }),
      exportParams({ min_chars: "200" }),
    );
    for (const row of rows) {
      expect(row.text.length).toBeGreaterThanOrEqual(200);
    }
  });
});

describe("model-summary query", () => {
  it("aggregates per-model counts over assistant text", async () => {
    const rows = await runQuery(
      db,
      "model-summary",
      z.object({ model: z.string(), messages: z.bigint(), total_chars: z.bigint() }),
      { after_date: null, before_date: null, project: null, host: null },
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.model).toBeTruthy();
      expect(Number(row.messages)).toBeGreaterThan(0);
      expect(Number(row.total_chars)).toBeGreaterThan(0);
    }
  });
});

describe("bare-refs query", () => {
  const Row = z.object({
    bucket: z.string(),
    ref_messages: z.bigint(),
    bare_messages: z.bigint(),
    linked_messages: z.bigint(),
    bare_pct: z.number(),
  });

  it.each([
    ["week", "2024-01-15"],
    ["model", "claude-opus-4-7-20260101"],
  ])("splits bare from linked refs per %s", async (per, bucket) => {
    const rows = await runQuery(db, "bare-refs", Row, filterParams({ per, project: "refs" }));
    // the fixture's fourth message (a list number, a standards ID, inline code, a plan
    // label) and the user's own #77 both fall outside the count
    expect(rows).toEqual([
      { bucket, ref_messages: 6n, bare_messages: 4n, linked_messages: 3n, bare_pct: 66.7 },
    ]);
  });
});

describe("cross-machine history", () => {
  it("tags imported rows with the host across sessions, messages, and content_items", async () => {
    await importFixtureHost("work");
    await reindex();

    for (const tbl of ["sessions", "messages", "content_items"]) {
      // oxlint-disable-next-line no-await-in-loop -- one DuckDB connection serves the suite; concurrent statements on it interleave.
      const rows = await db.query(
        `SELECT DISTINCT host FROM ${tbl} ORDER BY host`,
        z.object({ host: z.string() }),
      );
      expect(rows.map((r) => r.host)).toEqual(["local", "work"]);
    }
  });

  it("scopes to a host with host= and spans all hosts without it", async () => {
    await importFixtureHost("work");
    await reindex();

    const scoped = await runQuery(
      db,
      "search",
      z.object({ host: z.string() }),
      queryParams({ host: "work", query: "error" }),
    );
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((r) => r.host === "work")).toBe(true);

    const spanned = await runQuery(
      db,
      "search",
      z.object({ host: z.string() }),
      queryParams({ query: "error" }),
    );
    expect(new Set(spanned.map((r) => r.host))).toEqual(new Set(["local", "work"]));

    const scopedStats = await runQuery(
      db,
      "stats",
      z.object({ total_sessions: z.bigint() }),
      filterParams({ host: "work" }),
    );
    const allStats = await runQuery(
      db,
      "stats",
      z.object({ total_sessions: z.bigint() }),
      filterParams(),
    );
    expect(Number(allStats[0]?.total_sessions)).toBe(Number(scopedStats[0]?.total_sessions) * 2);
  });

  it("indexes a host whose files predate the local import", async () => {
    // Imported files can carry mtimes far older than anything already indexed
    // (rsync -a preserves source mtimes). The per-file catalog keys on path +
    // (mtime, size), so an old-mtime file on a new host is still a new path.
    await importFixtureHost("archive");
    for (const rel of ["-Users-test-project/basic.jsonl", "-Users-test-webapp/webapp.jsonl"]) {
      // oxlint-disable-next-line no-await-in-loop -- two fixture files; concurrency buys nothing.
      await backdate(join(importsDir, "archive", "projects", rel));
    }
    await reindex();

    const [row] = await db.query(
      "SELECT COUNT(*) AS n FROM sessions WHERE host = 'archive'",
      z.object({ n: z.bigint() }),
    );
    expect(Number(row?.n)).toBeGreaterThan(0);
  });

  it("forget removes a host's rows and synced files", async () => {
    await importFixtureHost("gone");
    await reindex();
    const [before] = await db.query(
      "SELECT COUNT(*) AS n FROM raw WHERE host = 'gone'",
      z.object({ n: z.bigint() }),
    );
    expect(Number(before?.n)).toBeGreaterThan(0);

    const removed = await forgetHost(db, "gone");
    expect(removed).toBe(Number(before?.n));
    await rm(join(importsDir, "gone"), { recursive: true, force: true });

    const [after] = await db.query(
      "SELECT COUNT(*) AS n FROM raw WHERE host = 'gone'",
      z.object({ n: z.bigint() }),
    );
    expect(Number(after?.n)).toBe(0);
    const sessions = await db.query(
      "SELECT DISTINCT host FROM sessions ORDER BY host",
      z.object({ host: z.string() }),
    );
    expect(sessions.map((r) => r.host)).toEqual(["local"]);
    expect(dirExists(join(importsDir, "gone"))).toBe(false);
  });

  // forget marks the derived tables stale before it deletes, which is what makes the
  // removal durable: its own rebuild may not run, and the host's files are already gone,
  // so no later refresh sees a change that would ask for one.
  it("drops a forgotten host from the derived tables after an interrupted forget", async () => {
    await importFixtureHost("gone");
    await reindex();

    await invalidateDerived(db);
    await deleteHostRows(db, "gone");
    await rm(join(importsDir, "gone"), { recursive: true, force: true });

    await reindex();

    const [row] = await db.query(
      "SELECT COUNT(*) AS n FROM content_items WHERE host = 'gone'",
      z.object({ n: z.bigint() }),
    );
    expect(Number(row?.n)).toBe(0);
  });

  it("keeps the same session distinct across hosts without merging or dropping", async () => {
    await importFixtureHost("alpha");
    await importFixtureHost("beta");
    await reindex();

    const hosts = await db.query(
      "SELECT host FROM sessions WHERE session_id = 'basic-session' ORDER BY host",
      z.object({ host: z.string() }),
    );
    expect(hosts.map((r) => r.host)).toEqual(["alpha", "beta", "local"]);

    const counts = await db.query(
      "SELECT host, COUNT(*) AS n FROM sessions GROUP BY host ORDER BY host",
      z.object({ host: z.string(), n: z.bigint() }),
    );
    expect(counts.map((r) => r.host)).toEqual(["alpha", "beta", "local"]);
    const distinct = new Set(counts.map((r) => Number(r.n)));
    expect(distinct.size).toBe(1);
    expect([...distinct][0]).toBeGreaterThan(0);
  });
});

describe("lossless ingestion", () => {
  it("ingests non-chat record types into raw", async () => {
    const rows = await db.query(
      "SELECT DISTINCT type FROM raw ORDER BY type",
      z.object({ type: z.string().nullable() }),
    );
    const types = rows.map((r) => r.type);
    for (const t of ["attachment", "system", "permission-mode", "queue-operation"]) {
      expect(types).toContain(t);
    }
  });

  it("exposes the full record taxonomy via the records view", async () => {
    const rows = await db.query(
      "SELECT kind, COUNT(*) AS n FROM records GROUP BY kind",
      z.object({ kind: z.string().nullable(), n: z.bigint() }),
    );
    const kinds = new Set(rows.map((r) => r.kind));
    expect(kinds).toContain("attachment:hook_success");
    expect(kinds).toContain("system:compact_boundary");
    expect(kinds).toContain("permission-mode");
  });
});

describe("hook_events", () => {
  it("parses a deny decision and reason from the stdout JSON of a hook_success", async () => {
    const [row] = await db.query(
      "SELECT decision, reason, command, blocked FROM hook_events WHERE tool_use_id = 'hk-write-1' AND kind = 'hook_success'",
      z.object({
        decision: z.string(),
        reason: z.string(),
        command: z.string(),
        blocked: z.boolean(),
      }),
    );
    expect(row?.decision).toBe("deny");
    expect(row?.reason).toContain("numbered sequences");
    expect(row?.command).toContain("numbering.ts");
    expect(row?.blocked).toBe(true);
  });

  it.each<{ name: string; toolUseId: string; reason: string; command: string | null }>([
    {
      name: "a string-encoded payload without a command",
      toolUseId: "hk-stop-1",
      reason: "Biome check failed. Auto-fix was attempted but issues remain.",
      command: null,
    },
    {
      name: "an object payload naming its command",
      toolUseId: "hk-stop-3",
      reason: "comment-density: trim the comments before stopping.",
      // oxlint-disable-next-line no-template-curly-in-string -- the fixture records the hook command unexpanded.
      command: "bun ${CLAUDE_PLUGIN_ROOT}/hooks/density.ts",
    },
  ])("unwraps a hook_blocking_error from $name", async ({ toolUseId, reason, command }) => {
    const [row] = await db.query(
      `SELECT reason, command, blocked FROM hook_events WHERE kind = 'hook_blocking_error' AND tool_use_id = '${toolUseId}'`,
      z.object({ reason: z.string(), command: z.string().nullable(), blocked: z.boolean() }),
    );
    expect(row).toEqual({ reason, command, blocked: true });
  });

  it("classifies an ask decision as a non-blocking interruption", async () => {
    const rows = await db.query(
      "SELECT decision FROM hook_events WHERE command LIKE '%check-tropes%'",
      z.object({ decision: z.string() }),
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.decision).toBe("ask");
    }
  });
});

describe("skill_loads view", () => {
  it("sizes each body in bytes", async () => {
    const rows = await db.query(
      `SELECT body_bytes FROM skill_loads WHERE session_id = 'skill-loads-session' AND skill = 'ship'`,
      z.object({ body_bytes: z.coerce.number() }),
    );
    expect(rows).toEqual([
      {
        body_bytes: "Base directory for this skill: /Users/test/.claude/skills/ship\n\n# Ship"
          .length,
      },
    ]);
  });

  it("records each body load with its trigger and plugin version", async () => {
    const rows = await db.query(
      `SELECT skill, plugin, plugin_version, trigger, tool_use_id FROM skill_loads
       WHERE session_id = 'skill-loads-session' ORDER BY timestamp`,
      z.object({
        skill: z.string(),
        plugin: z.string().nullable(),
        plugin_version: z.string().nullable(),
        trigger: z.string(),
        tool_use_id: z.string().nullable(),
      }),
    );
    expect(rows).toEqual([
      {
        skill: "performance:hill-climb",
        plugin: "performance",
        plugin_version: "6dd71451204e",
        trigger: "tool",
        tool_use_id: "sl-tool-1",
      },
      { skill: "ship", plugin: null, plugin_version: null, trigger: "harness", tool_use_id: null },
      {
        skill: "performance:hill-climb",
        plugin: "performance",
        plugin_version: "1a2b3c4d5e6f",
        trigger: "compaction",
        tool_use_id: null,
      },
    ]);
  });
});

describe("idle-compactions query", () => {
  it("reports size, band, time to the next prompt, and re-injected skills per idle compaction", async () => {
    const rows = await runQuery(
      db,
      "idle-compactions",
      z.object({
        session_id: z.string(),
        compact_pre_tokens: z.bigint(),
        in_window_band: z.boolean(),
        minutes_to_next_prompt: z.number().nullable(),
        next_prompt_source: z.string().nullable(),
        reinjected_skills: z.bigint(),
        reinjected_bytes: z.coerce.number().transform((bytes) => bytes > 0),
      }),
      filterParams({ window: null }),
    );
    expect(rows).toEqual([
      {
        session_id: "idle-resumed-session",
        compact_pre_tokens: 241_000n,
        in_window_band: true,
        minutes_to_next_prompt: 90,
        next_prompt_source: "typed",
        reinjected_skills: 2n,
        reinjected_bytes: true,
      },
      {
        session_id: "idle-abandoned-session",
        compact_pre_tokens: 305_000n,
        in_window_band: false,
        minutes_to_next_prompt: null,
        next_prompt_source: null,
        reinjected_skills: 0n,
        reinjected_bytes: false,
      },
    ]);
  });

  it("moves the band's upper edge with the window param", async () => {
    const rows = await runQuery(
      db,
      "idle-compactions",
      z.object({ session_id: z.string(), in_window_band: z.boolean() }),
      filterParams({ window: "400000" }),
    );
    expect(rows.every((r) => r.in_window_band)).toBe(true);
  });
});

describe("hook_blocks view", () => {
  it("surfaces deny, ask, and block decisions", async () => {
    const rows = await db.query(
      "SELECT decision FROM hook_blocks",
      z.object({ decision: z.string() }),
    );
    const decisions = new Set(rows.map((r) => r.decision));
    expect(decisions).toContain("deny");
    expect(decisions).toContain("ask");
    expect(decisions).toContain("block");
  });
});

const Latency = z.object({
  hook: z.string(),
  p95_ms: z.bigint().nullable(),
  ambient_p50_ms: z.bigint().nullable(),
  excess_p95_ms: z.bigint().nullable(),
});
type Latency = z.infer<typeof Latency>;

describe("hooks query", () => {
  it("aggregates runs, blocks, and asks per hook", async () => {
    const rows = await runQuery(
      db,
      "hooks",
      z.object({ hook: z.string(), runs: z.bigint(), blocks: z.bigint(), asks: z.bigint() }),
      filterParams({ event: null, hook: null }),
    );
    const tropes = rows.find((r) => r.hook.includes("check-tropes"));
    expect(tropes).toBeDefined();
    expect(Number(tropes?.asks)).toBe(2);
    const numbering = rows.find((r) => r.hook.includes("numbering.ts write"));
    expect(Number(numbering?.blocks)).toBe(1);
  });

  it("filters by hook glob", async () => {
    const rows = await runQuery(
      db,
      "hooks",
      z.object({ hook: z.string() }),
      filterParams({ event: null, hook: "*check-tropes*" }),
    );
    expect(rows.length).toBe(1);
    expect(rows[0]?.hook).toContain("check-tropes");
  });

  it("attributes an isolated slow hook to itself", async () => {
    // The culprit outnumbers its peers in its hour, so this also guards
    // leave-one-out: a self-inclusive baseline would sit at the culprit's own
    // ~3000ms and report no excess.
    const rows = await runQuery(db, "hooks", Latency, filterParams({ event: null, hook: null }));
    const culprit = rows.find((r) => r.hook.includes("culprit.ts"));
    expect(Number(culprit?.p95_ms)).toBeGreaterThan(2500);
    expect(Number(culprit?.ambient_p50_ms)).toBeLessThan(200);
    expect(Number(culprit?.excess_p95_ms)).toBeGreaterThan(2500);
  });

  it("does not attribute a host-wide slowdown to any one hook", async () => {
    const rows = await runQuery(db, "hooks", Latency, filterParams({ event: null, hook: null }));
    const ambient = rows.find((r) => r.hook.includes("ambient-a.ts"));
    expect(Number(ambient?.p95_ms)).toBeGreaterThan(2500);
    expect(Number(ambient?.ambient_p50_ms)).toBeGreaterThan(2500);
    expect(Number(ambient?.excess_p95_ms)).toBeLessThan(100);
  });

  it("computes the ambient baseline before the hook filter", async () => {
    const rows = await runQuery(
      db,
      "hooks",
      Latency,
      filterParams({ event: null, hook: "*culprit*" }),
    );
    expect(rows.length).toBe(1);
    // The baseline comes from the hook's peers. Scoping to one hook must not
    // remove them, or every filtered run would look ambient-free.
    expect(rows[0]?.ambient_p50_ms).not.toBeNull();
    expect(Number(rows[0]?.ambient_p50_ms)).toBeLessThan(200);
  });

  it("reports no baseline for a hook with no timed runs", async () => {
    const rows = await runQuery(db, "hooks", Latency, filterParams({ event: null, hook: null }));
    const stop = rows.find((r) => r.hook === "Stop");
    expect(stop?.ambient_p50_ms).toBeNull();
    // GREATEST skips NULL arguments, so a missing baseline must not read as zero excess.
    expect(stop?.excess_p95_ms).toBeNull();
  });

  it("excludes untimed runs of a hook that has a baseline", async () => {
    const rows = await runQuery(db, "hooks", Latency, filterParams({ event: null, hook: null }));
    // partly-timed.ts has one 3000ms run against 70ms peers plus nine untimed
    // runs. Counting those as zero excess would drag the p95 down to ~1600.
    const partly = rows.find((r) => r.hook.includes("partly-timed.ts"));
    expect(Number(partly?.ambient_p50_ms)).toBeLessThan(200);
    expect(Number(partly?.excess_p95_ms)).toBeGreaterThan(2500);
  });
});

describe("catalog-reinjection-thrash-sessions query", () => {
  it("splits catalog injections into main-thread and sidechain", async () => {
    const rows = await runQuery(
      db,
      "catalog-reinjection-thrash-sessions",
      z.object({
        session_id: z.string(),
        main_injections: z.bigint(),
        sidechain_injections: z.bigint(),
        main_ktokens: z.number(),
        sidechain_ktokens: z.number(),
      }),
      filterParams({ min_injections: "6" }),
    );
    const row = rows.find((r) => r.session_id === "delegation-session");
    expect(Number(row?.main_injections)).toBe(2);
    expect(Number(row?.sidechain_injections)).toBe(12);
    expect(Number(row?.sidechain_ktokens)).toBeGreaterThan(Number(row?.main_ktokens));
  });
});

const Blocked = z.object({
  hook: z.string(),
  blocks: z.bigint(),
  denies: z.bigint(),
  asks: z.bigint(),
  recovered_denies: z.bigint(),
  subagent_blocks: z.bigint(),
  sessions: z.bigint(),
  agent_threads: z.bigint(),
  storm_threads: z.bigint(),
  max_burst: z.bigint(),
});
type Blocked = z.infer<typeof Blocked>;

describe("subagent attribution", () => {
  it("labels a workflow-nested subagent, which lives one directory deeper", async () => {
    // Roughly 40% of subagent transcripts land under subagents/workflows/wf_<id>/.
    // A pattern anchored on subagents/<file>.jsonl misses every one of them and
    // silently reclassifies the rows as main-thread.
    const rows = await db.query(
      "SELECT agent_id FROM tool_calls WHERE tool_id = 'attr-deny-1'",
      z.object({ agent_id: z.string().nullable() }),
    );
    expect(rows).toEqual([{ agent_id: "agent-nested" }]);
  });

  it("credits a spawn echoed into the subagent transcript to the parent", async () => {
    // The Agent tool_use appears in both transcripts under different uuids. The parent
    // made the call, so the main-thread copy has to win the cross-file dedup.
    const rows = await db.query(
      "SELECT agent_id FROM tool_calls WHERE tool_id = 'attr-spawn-1'",
      z.object({ agent_id: z.string().nullable() }),
    );
    expect(rows).toEqual([{ agent_id: null }]);
  });
});

describe("hook-blocks query", () => {
  it("groups by signature and counts repeat storms within a session", async () => {
    const rows = await runQuery(db, "hook-blocks", Blocked, filterParams({ hook: null }));
    const emdash = rows.find((r) => r.hook.includes("check-tropes"));
    expect(Number(emdash?.blocks)).toBe(2);
    expect(Number(emdash?.asks)).toBe(2);
    // Both em-dash asks land in one session, so it is a storm of burst 2.
    expect(Number(emdash?.storm_threads)).toBe(1);
    expect(Number(emdash?.max_burst)).toBe(2);
  });

  it("recovers a PreToolUse deny that left no hook record", async () => {
    const rows = await runQuery(db, "hook-blocks", Blocked, filterParams({ hook: null }));
    const denied = rows.find((r) => r.hook === "git:block-default-branch-commit");
    // One deny on a main thread plus three from the subagent fixtures.
    expect(Number(denied?.blocks)).toBe(4);
    expect(Number(denied?.denies)).toBe(4);
    expect(Number(denied?.recovered_denies)).toBe(4);
  });

  it("keys a burst on the agent thread, not the session a subagent inherits", async () => {
    // A subagent writes its own transcript but stamps every line with the parent's
    // sessionId. Keyed on the session, hooks-session's one main-thread deny and two
    // subagent denies read as a single burst of 3 by the parent. They are three
    // independent contexts, so the worst burst is the one subagent that hit it twice.
    const rows = await runQuery(db, "hook-blocks", Blocked, filterParams({ hook: null }));
    const denied = rows.find((r) => r.hook === "git:block-default-branch-commit");
    expect(Number(denied?.max_burst)).toBe(2);
    expect(Number(denied?.sessions)).toBe(2);
    // hooks-session's main thread, its subagent, and the nested workflow subagent.
    // A NULL agent_id groups as its own context rather than dropping out of the count.
    expect(Number(denied?.agent_threads)).toBe(3);
    expect(Number(denied?.subagent_blocks)).toBe(3);
  });

  it("recovers a deny whose reason carries the harness's PreToolUse:<Tool> hook error: prefix", async () => {
    const rows = await db.query(
      "SELECT hook_name, reason FROM hook_denies WHERE tool_use_id = 'hk-deny-3'",
      z.object({ hook_name: z.string(), reason: z.string() }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.hook_name).toBe("pull-request:validate-body");
    expect(rows[0]?.reason).toStartWith("Fix the PR body before retrying");
  });

  it("names the subagent that was denied and leaves the parent's own deny unlabelled", async () => {
    const rows = await db.query(
      "SELECT tool_use_id, agent_id FROM hook_denies WHERE tool_use_id LIKE 'hk-%deny-1'",
      z.object({ tool_use_id: z.string(), agent_id: z.string().nullable() }),
    );
    expect(Object.fromEntries(rows.map((r) => [r.tool_use_id, r.agent_id]))).toEqual({
      "hk-deny-1": null,
      "hk-sub-deny-1": "agent-mine-hooks",
    });
  });

  it("does not recount an ask the user declined as a recovered deny", async () => {
    // A declined ask leaves both a hook record and an error carrying the same reason
    // text. Counting both would inflate every hook that asks.
    const rows = await runQuery(
      db,
      "hook-blocks",
      z.object({ hook: z.string(), recovered_denies: z.bigint() }),
      filterParams({ hook: null }),
    );
    const emdash = rows.find((r) => r.hook.includes("check-tropes"));
    expect(Number(emdash?.recovered_denies)).toBe(0);
  });
});

describe("hook_events origin", () => {
  it("counts a project-dir .claude/hooks script as project_local, not shared config", async () => {
    const rows = await db.query(
      "SELECT origin, COUNT(*) AS fires, SUM(duration_ms) / 1000.0 AS total_s FROM hook_events GROUP BY origin",
      z.object({
        origin: z.string().nullable(),
        fires: z.bigint(),
        total_s: z.number().nullable(),
      }),
    );
    const local = rows.find((r) => r.origin === "project_local");
    const shared = rows.find((r) => r.origin === "shared_config");
    expect(Number(local?.fires)).toBeGreaterThan(0);
    // The ruff.sh fire is the slowest hook in the fixture at 2.4s. Landing it in
    // shared_config would put a repo's latency on the portable config's bill.
    expect(Number(local?.total_s)).toBeGreaterThanOrEqual(2.4);
    expect(Number(shared?.fires)).toBeGreaterThan(0);
  });
});

describe("activity query", () => {
  it("counts human and automated interaction signals", async () => {
    const rows = await runQuery(
      db,
      "activity",
      z.object({ signal: z.string(), count: z.bigint() }),
      filterParams(),
    );
    const bySignal = new Map(rows.map((r) => [r.signal, Number(r.count)]));
    // compactions-session fixtures add four typed prompts to the two elsewhere.
    expect(bySignal.get("prompt: typed")).toBe(6);
    expect(bySignal.get("prompt: queued")).toBe(1);
    expect(bySignal.get("prompt: system")).toBe(1);
    // `promptSource` calls this turn `queued`; the attachment says who queued it.
    expect(bySignal.get("queued command: auto-continuation")).toBe(1);
    expect(bySignal.get("interruptions")).toBe(1);
    expect(bySignal.get("compactions")).toBe(6);
    // The boundary's trigger says only manual or auto; the notice after it names idle
    // and away compactions, and `precomputed` names a background summary.
    expect(bySignal.get("compaction: manual")).toBe(1);
    expect(bySignal.get("compaction: auto")).toBe(1);
    expect(bySignal.get("compaction: idle")).toBe(2);
    expect(bySignal.get("compaction: away")).toBe(1);
    expect(bySignal.get("compaction: precomputed")).toBe(1);
    expect(bySignal.get("mode: auto")).toBe(1);
    // hooks-session contributes one, plan-iterations-session (added for the
    // plan-iterations query) contributes a second.
    expect(bySignal.get("mode: plan")).toBe(2);
    // seven system:api_error records plus two assistant isApiErrorMessage
    // markers, the surface that replaced it in newer CLI versions
    expect(bySignal.get("api errors/retries")).toBe(9);
  });

  it("scopes timestamp-less signals by their session's last activity", async () => {
    const windowed = await runQuery(
      db,
      "activity",
      z.object({ signal: z.string(), count: z.bigint() }),
      filterParams({ after_date: "2024-01-01", before_date: "2024-02-15" }),
    );
    const inWindow = new Map(windowed.map((r) => [r.signal, Number(r.count)]));
    expect(inWindow.get("mode: plan")).toBe(2);

    const later = await runQuery(
      db,
      "activity",
      z.object({ signal: z.string(), count: z.bigint() }),
      filterParams({ after_date: "2025-01-01" }),
    );
    const outOfWindow = new Map(later.map((r) => [r.signal, Number(r.count)]));
    expect(outOfWindow.get("mode: plan")).toBeUndefined();
  });
});

describe("diagnostics view and query", () => {
  it("unnests one row per diagnostic with severity, source, and code", async () => {
    const rows = await db.query(
      "SELECT severity, source, code, file FROM diagnostics ORDER BY severity",
      z.object({ severity: z.string(), source: z.string(), code: z.string(), file: z.string() }),
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]?.severity).toBe("Error");
    expect(rows[0]?.source).toBe("ty");
    expect(rows[0]?.code).toBe("unresolved-import");
    expect(rows[0]?.file).toBe("/Users/test/project/app.py");
  });
});

describe("file_operations view", () => {
  it("captures file edits with the attributed skill", async () => {
    const [row] = await db.query(
      "SELECT operation, attribution_skill FROM file_operations WHERE file_path = '/Users/test/project/doc.md' AND operation = 'Write'",
      z.object({ operation: z.string(), attribution_skill: z.string() }),
    );
    expect(row?.operation).toBe("Write");
    expect(row?.attribution_skill).toBe("writing:writing");
  });
});

describe("pr_links view", () => {
  it("dedupes re-emitted links to one row keeping the first emission's timestamp", async () => {
    const rows = await db.query(
      "SELECT pr_number, repository, timestamp::VARCHAR AS ts FROM pr_links WHERE session_id = 'hooks-session'",
      z.object({ pr_number: z.bigint(), repository: z.string(), ts: z.string() }),
    );
    expect(rows).toHaveLength(1);
    expect(Number(rows[0]?.pr_number)).toBe(42);
    expect(rows[0]?.repository).toBe("test/project");
    expect(rows[0]?.ts).toStartWith("2024-01-19 10:08:30");
  });
});

describe("outcomes query", () => {
  const metrics = (rows: { metric: string; count: bigint }[]) =>
    Object.fromEntries(rows.map((r) => [r.metric, Number(r.count)]));

  it("classifies every session's terminal state", async () => {
    const rows = await runQuery(
      db,
      "outcomes",
      z.object({ metric: z.string(), count: z.bigint() }),
      filterParams({ ongoing_hours: null }),
    );
    // shipped covers both signals: hooks-session via its pr-link record,
    // ship-session via a git push Bash command with no pr-link
    expect(metrics(rows)).toEqual({
      "sessions: shipped": 2,
      "sessions: ongoing": 1,
      "sessions: handed-off": 2,
      "sessions: abandoned-with-edits": 4,
      "sessions: no-artifact": 23,
      "prs opened (distinct urls)": 1,
      "prs needing multiple sessions": 0,
    });
  });

  it("widens the ongoing window via ongoing_hours without reclassifying shipped work", async () => {
    const rows = await runQuery(
      db,
      "outcomes",
      z.object({ metric: z.string(), count: z.bigint() }),
      filterParams({ ongoing_hours: "1000" }),
    );
    // 1000 hours reaches past the corpus start, so every unshipped session
    // reads as ongoing; the shipped ones keep their state
    expect(metrics(rows)).toEqual({
      "sessions: shipped": 2,
      "sessions: ongoing": 30,
      "prs opened (distinct urls)": 1,
      "prs needing multiple sessions": 0,
    });
  });
});

describe("subagent-effort query", () => {
  // Same delegation-session spawns: the Explore spawn's transcript records high effort on
  // opus, the pinned github:logs spawn records low effort on haiku, and the override
  // spawns' transcripts record no effort field. The fork is excluded.
  const EffortRow = z.object({
    subagent_type: z.string(),
    effort: z.string().nullable(),
    model: z.string().nullable(),
    spawns: z.bigint(),
    median_output_tokens: z.bigint().nullable(),
    median_wall_s: z.number().nullable(),
    est_cost_usd: z.number().nullable(),
  });

  async function effortRows() {
    return (await runQuery(db, "subagent-effort", EffortRow, filterParams())).filter((r) =>
      ["Explore", "github:logs", "general-purpose"].includes(r.subagent_type),
    );
  }

  it("reports the effort each subagent transcript ran at", async () => {
    const rows = await effortRows();
    expect(rows.find((r) => r.subagent_type === "Explore")).toMatchObject({
      effort: "high",
      model: "opus",
    });
    expect(rows.find((r) => r.subagent_type === "github:logs")).toMatchObject({
      effort: "low",
      model: "haiku",
    });
  });

  it("leaves effort null when the transcript does not record it", async () => {
    const rows = await effortRows();
    const generic = rows.filter((r) => r.subagent_type === "general-purpose");
    expect(generic.every((r) => r.effort === null)).toBe(true);
  });

  it("sums tokens from the subagent's own transcript", async () => {
    const rows = await effortRows();
    expect(Number(rows.find((r) => r.subagent_type === "Explore")?.median_output_tokens)).toBe(500);
  });
});

describe("delegation query", () => {
  // delegation-session (opus main model) spawns five Agent calls: an Explore call
  // left to inherit (actual model opus, via its subagent transcript), which lands
  // on the generic path because Explore inherits the parent model (capped at Opus)
  // rather than pinning Haiku, a generic call with an explicit `model: haiku`
  // override (actual haiku, a cheaper override), a pinned `github:logs` call
  // (actual haiku, no override needed), a fork (must be excluded entirely), and a
  // generic call with an explicit `model: sonnet` override resolved via the tool
  // result's `resolvedModel` rather than a transcript join (actual sonnet, cheaper
  // override).
  const DelegationRow = z.object({
    parent_family: z.string(),
    path: z.string(),
    actual_family: z.string(),
    spawns: z.bigint(),
    path_spawns: z.bigint(),
    pct_of_path: z.number(),
    override_rate_pct: z.number(),
    cheaper_override_rate_pct: z.number(),
    expensive_output_tokens: z.bigint(),
    expensive_cache_creation_tokens: z.bigint(),
  });
  type DelegationRow = z.infer<typeof DelegationRow>;

  async function delegationRows() {
    return runQuery(db, "delegation", DelegationRow, filterParams());
  }

  it("excludes fork spawns entirely", async () => {
    const rows = await delegationRows();
    const total = rows
      .filter((r) => r.parent_family === "opus")
      .reduce((sum, r) => sum + Number(r.spawns), 0);
    // 5 calls minus the excluded fork leaves 4 counted spawns.
    expect(total).toBe(4);
  });

  it("separates the generic path from the pinned-agent path", async () => {
    const rows = await delegationRows();
    const generic = rows.find((r) => r.parent_family === "opus" && r.path === "generic");
    const pinned = rows.filter((r) => r.parent_family === "opus" && r.path === "pinned");
    expect(Number(generic?.path_spawns)).toBe(3);
    expect(Number(pinned[0]?.path_spawns)).toBe(1);
    expect(pinned.map((r) => r.actual_family)).toEqual(["haiku"]);
  });

  it("counts an Explore spawn as generic, since it inherits the parent model rather than pinning Haiku", async () => {
    const rows = await delegationRows();
    // The Explore spawn ran on opus (inherited from the opus parent, capped) and
    // carried no override, so it is a real delegation miss on the generic path.
    // The only pinned spawn is github:logs on haiku. Nothing opus-family reaches
    // the pinned path, which is what a pre-fix (Explore-pinned) query would show.
    const pinned = rows.filter((r) => r.parent_family === "opus" && r.path === "pinned");
    expect(pinned.map((r) => r.actual_family)).toEqual(["haiku"]);
    const genericOpus = rows.find(
      (r) => r.parent_family === "opus" && r.path === "generic" && r.actual_family === "opus",
    );
    expect(Number(genericOpus?.spawns)).toBe(1);
  });

  it("resolves the actual model from the subagent transcript when the tool result carries no resolvedModel", async () => {
    const rows = await delegationRows();
    const inherited = rows.find(
      (r) => r.parent_family === "opus" && r.path === "generic" && r.actual_family === "opus",
    );
    expect(Number(inherited?.spawns)).toBe(1);
  });

  it("resolves the actual model from resolvedModel when the tool result carries it", async () => {
    const rows = await delegationRows();
    const resolved = rows.find(
      (r) => r.parent_family === "opus" && r.path === "generic" && r.actual_family === "sonnet",
    );
    expect(Number(resolved?.spawns)).toBe(1);
  });

  it("computes override and cheaper-override rates as a fraction of every spawn in the group", async () => {
    const rows = await delegationRows();
    const generic = rows.find((r) => r.parent_family === "opus" && r.path === "generic");
    // 2 of 3 generic spawns carried an explicit override (haiku, sonnet), and
    // both were cheaper than the opus main model.
    expect(generic?.override_rate_pct).toBeCloseTo(66.7, 1);
    expect(generic?.cheaper_override_rate_pct).toBeCloseTo(66.7, 1);
    const pinned = rows.find((r) => r.parent_family === "opus" && r.path === "pinned");
    expect(pinned?.override_rate_pct).toBe(0);
  });

  it("sums expensive-model spend only from spawns whose actual family is opus/fable", async () => {
    const rows = await delegationRows();
    const generic = rows.filter((r) => r.parent_family === "opus" && r.path === "generic");
    // Only the inherited (actual opus) spawn's subagent transcript counts.
    for (const row of generic) {
      expect(Number(row.expensive_output_tokens)).toBe(500);
      expect(Number(row.expensive_cache_creation_tokens)).toBe(200);
    }
    const pinned = rows.filter((r) => r.parent_family === "opus" && r.path === "pinned");
    for (const row of pinned) {
      expect(Number(row.expensive_output_tokens)).toBe(0);
    }
  });
});

describe("change catalog", () => {
  it("indexes a file rsynced in with an old mtime after the host was imported", async () => {
    await importFixtureHost("work");
    await reindex();

    // rsync -a re-syncs deliver new files with preserved (old) source mtimes.
    const late = join(importsDir, "work", "projects", "-Users-test-project", "late.jsonl");
    await Bun.write(
      late,
      `${JSON.stringify({
        type: "user",
        sessionId: "late-session",
        cwd: "/Users/test/project",
        timestamp: "2024-01-15T10:00:00.000Z",
        message: { role: "user", content: "hello from the past" },
      })}\n`,
    );
    await backdate(late);
    await reindex();

    const rows = await db.query(
      "SELECT session_id FROM raw WHERE session_id = 'late-session'",
      z.object({ session_id: z.string() }),
    );
    expect(rows).toHaveLength(1);
  });

  it("reimports a file whose content changed and drops its stale rows", async () => {
    await importFixtureHost("edited");
    await reindex();
    const target = join(importsDir, "edited", "projects", "-Users-test-project", "basic.jsonl");
    const original = await Bun.file(target).text();
    await Bun.write(
      target,
      `${original}${JSON.stringify({
        type: "user",
        sessionId: "basic-session",
        cwd: "/Users/test/project",
        timestamp: "2024-01-15T11:00:00.000Z",
        message: { role: "user", content: "appended line" },
      })}\n`,
    );
    await reindex();

    const [row] = await db.query(
      "SELECT COUNT(*) AS n FROM raw WHERE host = 'edited' AND source_file = $path",
      z.object({ n: z.bigint() }),
      { path: target },
    );
    const originalLines = original.trim().split("\n").length;
    expect(Number(row?.n)).toBe(originalLines + 1);
  });

  it("drops rows for files that disappear", async () => {
    await importFixtureHost("shrinking");
    await reindex();
    const target = join(importsDir, "shrinking", "projects", "-Users-test-project", "basic.jsonl");
    const [before] = await db.query(
      "SELECT COUNT(*) AS n FROM raw WHERE host = 'shrinking' AND source_file = $path",
      z.object({ n: z.bigint() }),
      { path: target },
    );
    expect(Number(before?.n)).toBeGreaterThan(0);

    await rm(target);
    await reindex();

    for (const table of ["raw", "content_items", "indexed_files"]) {
      const column = table === "indexed_files" ? "path" : "source_file";
      // oxlint-disable-next-line no-await-in-loop -- one DuckDB connection serves the suite; concurrent statements on it interleave.
      const [after] = await db.query(
        `SELECT COUNT(*) AS n FROM ${table} WHERE host = 'shrinking' AND ${column} = $path`,
        z.object({ n: z.bigint() }),
        { path: target },
      );
      expect(Number(after?.n)).toBe(0);
    }
  });

  it("keeps a host's rows when its root directory is missing", async () => {
    await importFixtureHost("unmounted");
    await reindex();
    await rm(join(importsDir, "unmounted", "projects"), { recursive: true, force: true });
    await reindex();

    const [row] = await db.query(
      "SELECT COUNT(*) AS n FROM raw WHERE host = 'unmounted'",
      z.object({ n: z.bigint() }),
    );
    expect(Number(row?.n)).toBeGreaterThan(0);
  });

  // chmod 000 does not restrict root, so the walk would succeed there
  it.skipIf(process.getuid?.() === 0)(
    "aborts and keeps a host's rows when the scan fails mid-walk",
    async () => {
      await importFixtureHost("guarded");
      await reindex();
      const [before] = await db.query(
        "SELECT COUNT(*) AS n FROM raw WHERE host = 'guarded'",
        z.object({ n: z.bigint() }),
      );
      expect(Number(before?.n)).toBeGreaterThan(0);

      const subdir = join(importsDir, "guarded", "projects", "-Users-test-project");
      await $`chmod 000 ${subdir}`.quiet();
      try {
        const outcome = await reindex().then(
          () => "resolved",
          () => "rejected",
        );
        expect(outcome).toBe("rejected");
      } finally {
        await $`chmod 755 ${subdir}`.quiet();
      }

      const [after] = await db.query(
        "SELECT COUNT(*) AS n FROM raw WHERE host = 'guarded'",
        z.object({ n: z.bigint() }),
      );
      expect(Number(after?.n)).toBe(Number(before?.n));
    },
  );
});

describe("incremental content_items", () => {
  // Rows content_items or search_items holds that a full rebuild would not, plus the reverse.
  // The macros build the sessions in content_item_scope, so every session goes in it.
  async function driftFromFullRebuild(): Promise<number> {
    await db.run("DELETE FROM content_item_scope");
    await db.run("INSERT INTO content_item_scope SELECT DISTINCT host, session_id FROM raw");
    const drift = (table: string, rows: string) => `(SELECT COUNT(*) FROM (
       (SELECT * FROM ${table} EXCEPT ALL SELECT * FROM ${rows}())
       UNION ALL
       (SELECT * FROM ${rows}() EXCEPT ALL SELECT * FROM ${table})
     ))`;
    const [row] = await db.query(
      `SELECT ${drift("content_items", "content_item_rows")}
         + ${drift("search_items", "search_item_rows")} AS n`,
      z.object({ n: z.bigint() }),
    );
    return Number(row?.n);
  }

  const line = (uuid: string, source: JsonObject) =>
    `${JSON.stringify({
      type: "assistant",
      sessionId: "order-session",
      cwd: "/Users/test/order",
      timestamp: "2024-02-01T10:00:00.000Z",
      uuid,
      ...source,
    })}\n`;
  const spawn = (uuid: string, extra: JsonObject = {}) =>
    line(uuid, {
      message: {
        role: "assistant",
        content: [{ type: "tool_use", id: "order-spawn", name: "Agent", input: {} }],
      },
      ...extra,
    });

  it("matches a full rebuild after files are edited, added and removed", async () => {
    await importFixtureHost("drift");
    await reindex();
    const project = join(importsDir, "drift", "projects", "-Users-test-project");
    const basic = join(project, "basic.jsonl");
    await Bun.write(basic, `${await Bun.file(basic).text()}${spawn("drift-appended")}`);
    await Bun.write(join(project, "added.jsonl"), spawn("drift-added", { sessionId: "added" }));
    await rm(join(project, "attribution.jsonl"));
    await reindex();

    expect(await driftFromFullRebuild()).toBe(0);
  });

  it.each([
    ["parent", true],
    ["subagent", false],
  ])("keeps the parent's spawn when the %s imports first", async (_, parentFirst) => {
    const projects = join(tmpDir, "order-projects");
    const project = join(projects, "-Users-test-order");
    const files = [
      [join(project, "order.jsonl"), spawn("order-parent")],
      [
        join(project, "subagents", "agent-order.jsonl"),
        spawn("order-echo", { isSidechain: true, timestamp: "2024-02-01T10:00:05.000Z" }),
      ],
    ] as const;
    for (const [path, text] of parentFirst ? files : files.toReversed()) {
      // oxlint-disable-next-line no-await-in-loop -- each file lands in its own refresh.
      await Bun.write(path, text);
      // oxlint-disable-next-line no-await-in-loop -- each file lands in its own refresh.
      await ensureIndex(db, { projectsDir: projects, importsDir });
    }

    const rows = await db.query(
      "SELECT agent_id FROM tool_calls WHERE tool_id = 'order-spawn'",
      z.object({ agent_id: z.string().nullable() }),
    );
    expect(rows).toEqual([{ agent_id: null }]);
    expect(await driftFromFullRebuild()).toBe(0);
  });
});

describe("view versioning", () => {
  it("rebuilds views when the stored fingerprint is stale, even with no file changes", async () => {
    await db.run("DROP VIEW tool_calls");
    await db.run("UPDATE index_meta SET views_hash = 'stale'");
    await reindex();

    const rows = await db.query(
      "SELECT tool_name FROM tool_calls LIMIT 1",
      z.object({ tool_name: z.string() }),
    );
    expect(rows.length).toBeGreaterThan(0);
  });

  // The lake publish reads the index file while a refresh runs and refuses a null
  // views_hash, so the telemetry phase, the slowest, must not hold the marker down.
  it("restores views_hash before the telemetry phase runs", async () => {
    await db.run("UPDATE index_meta SET views_hash = NULL");
    const blocker = join(tmpDir, "not-a-dir");
    await Bun.write(blocker, "");

    const failure = await ensureIndex(db, {
      projectsDir: fixturesDir,
      importsDir,
      profilesDir: join(blocker, "profiles"),
    }).then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(Error);

    const [marker] = await db.query(
      "SELECT views_hash FROM index_meta",
      z.object({ views_hash: z.string().nullable() }),
    );
    expect(marker?.views_hash).not.toBeNull();
  });

  it("skips the rebuild when the fingerprint matches and no files changed", async () => {
    await db.run("DROP VIEW tool_calls");
    await reindex();

    expect(db.query("SELECT * FROM tool_calls LIMIT 1", z.unknown())).rejects.toThrow();
  });
});

describe("pinned column derivation", () => {
  // A root that does not exist is skipped rather than read, so ensureIndex touches no
  // file and anything that changes in raw came from raw itself.
  async function reindexWithoutDisk() {
    const gone = join(tmpDir, "gone");
    await ensureIndex(db, { projectsDir: gone, importsDir: gone });
  }

  it("re-derives the projected columns from raw.data without re-reading the files", async () => {
    await db.run("UPDATE raw SET session_id = 'clobbered', input_tokens = -1");
    await db.run("UPDATE index_meta SET import_hash = 'stale'");

    await reindexWithoutDisk();

    const [row] = await db.query(
      `
      SELECT
        COUNT(*) AS n,
        COUNT(*) FILTER (WHERE session_id = 'clobbered') AS clobbered,
        COUNT(*) FILTER (WHERE input_tokens = -1) AS negative
      FROM raw
    `,
      z.object({ n: z.bigint(), clobbered: z.bigint(), negative: z.bigint() }),
    );
    expect(Number(row?.n)).toBeGreaterThan(0);
    expect(Number(row?.clobbered)).toBe(0);
    expect(Number(row?.negative)).toBe(0);
  });

  it("rebuilds the tables derived from raw after a re-derivation", async () => {
    await db.run("DROP VIEW tool_calls");
    await db.run("UPDATE index_meta SET import_hash = 'stale'");

    await reindexWithoutDisk();

    const rows = await db.query(
      "SELECT tool_name FROM tool_calls LIMIT 1",
      z.object({ tool_name: z.string() }),
    );
    expect(rows.length).toBeGreaterThan(0);
  });

  // A rewritten raw leaves content_items holding rows from the projection that was just
  // replaced. Nothing about that table says so, so the marker has to be written before
  // the rewrite for an interrupted run to be recoverable.
  it("marks the derived tables stale before rewriting raw", async () => {
    await db.run("UPDATE index_meta SET import_hash = 'stale'");

    // ensureSchema is everything a refresh does before it can reach rebuildViews, so
    // stopping here is the widest crash window the rewrite opens.
    await ensureSchema(db);
    const [marker] = await db.query(
      "SELECT views_hash FROM index_meta",
      z.object({ views_hash: z.string().nullable() }),
    );
    expect(marker?.views_hash).toBeNull();

    // The fingerprint is current again now, and no file changed, so the marker is the
    // only thing left asking for the rebuild.
    await db.run("DELETE FROM content_items");
    await reindexWithoutDisk();

    const [row] = await db.query(
      "SELECT COUNT(*) AS n FROM content_items",
      z.object({ n: z.bigint() }),
    );
    expect(Number(row?.n)).toBeGreaterThan(0);
  });

  it("records the fingerprint without rewriting an index that predates the check", async () => {
    await db.run("UPDATE raw SET session_id = 'untouched'");
    await db.run("UPDATE index_meta SET import_hash = NULL");

    await reindexWithoutDisk();

    const [row] = await db.query(
      `
      SELECT
        (SELECT COUNT(*) FROM raw WHERE session_id = 'untouched') AS untouched,
        (SELECT import_hash FROM index_meta) AS hash
    `,
      z.object({ untouched: z.bigint(), hash: z.string().nullable() }),
    );
    expect(Number(row?.untouched)).toBeGreaterThan(0);
    expect(row?.hash).not.toBeNull();
  });

  // The projection can change between an index's build and the first run that stamps
  // it. Stamping over a raw that still carries a dropped column left every later
  // import failing on a column-count mismatch.
  it("rewrites an unstamped index whose columns no longer match the projection", async () => {
    await db.run("ALTER TABLE raw ADD COLUMN summary VARCHAR");
    await db.run("UPDATE index_meta SET import_hash = NULL");

    const rewritten = await ensureSchema(db);
    expect(rewritten).toBe(true);

    const columns = await db.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'raw'",
      z.object({ column_name: z.string() }),
    );
    expect(columns.map((c) => c.column_name)).not.toContain("summary");

    // Invalidating the catalog's stats sends every fixture back through import.sql,
    // which is where the column-count mismatch used to surface.
    await db.run("UPDATE indexed_files SET mtime = -1, size = -1");
    await reindex();
    const [row] = await db.query("SELECT COUNT(*) AS n FROM raw", z.object({ n: z.bigint() }));
    expect(Number(row?.n)).toBeGreaterThan(0);
  });

  // An adopted index may already carry a content_items left behind a committed import by
  // the code that built it, and its hashes and catalog all read as current.
  it("rebuilds the derived tables when adopting an index that predates the check", async () => {
    await db.run("UPDATE index_meta SET import_hash = NULL");
    await db.run("DELETE FROM content_items");

    await reindexWithoutDisk();

    const [row] = await db.query(
      "SELECT COUNT(*) AS n FROM content_items",
      z.object({ n: z.bigint() }),
    );
    expect(Number(row?.n)).toBeGreaterThan(0);
  });
});

describe("index version migration", () => {
  // The tests that re-import every fixture can run past bun's 5s default on a CI runner under DuckDB 2.0.

  // A run that drops content_items and dies before rebuilding it leaves the catalog
  // current and views_hash unchanged, so nothing else would ask for the rebuild.
  it("rebuilds a derived table an interrupted run left behind", async () => {
    await db.run("DROP TABLE content_items");
    await reindex();

    const [row] = await db.query(
      "SELECT COUNT(*) AS n FROM content_items",
      z.object({ n: z.bigint() }),
    );
    expect(Number(row?.n)).toBeGreaterThan(0);
  });

  it("re-imports every file instead of emptying the index", async () => {
    const [before] = await db.query("SELECT COUNT(*) AS n FROM raw", z.object({ n: z.bigint() }));

    await db.run("UPDATE raw SET type = 'clobbered'");
    await db.run("UPDATE index_meta SET version = 0");
    await reindex();

    const [after] = await db.query(
      `
      SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE type = 'clobbered') AS clobbered FROM raw
    `,
      z.object({ n: z.bigint(), clobbered: z.bigint() }),
    );
    expect(after?.n).toBe(before?.n);
    expect(Number(after?.clobbered)).toBe(0);
  }, 30_000);

  // The old migration dropped raw outright, so a host that happened to be unreachable
  // during the bump lost its whole corpus: ensureIndex skips a missing root, so nothing
  // ever re-imported it.
  it("keeps rows for a host whose root is unreachable", async () => {
    await importFixtureHost("detached");
    await reindex();
    const [before] = await db.query(
      "SELECT COUNT(*) AS n FROM raw WHERE host = 'detached'",
      z.object({ n: z.bigint() }),
    );
    expect(Number(before?.n)).toBeGreaterThan(0);

    await rm(join(importsDir, "detached", "projects"), { recursive: true, force: true });
    await db.run("UPDATE index_meta SET version = 0");
    await reindex();

    const [after] = await db.query(
      "SELECT COUNT(*) AS n FROM raw WHERE host = 'detached'",
      z.object({ n: z.bigint() }),
    );
    expect(after?.n).toBe(before?.n);
  }, 30_000);

  it("still drops rows for files deleted from disk", async () => {
    await importFixtureHost("archived");
    await reindex();

    const projects = join(importsDir, "archived", "projects");
    await rm(projects, { recursive: true, force: true });
    mkdirSync(projects, { recursive: true });

    await db.run("UPDATE index_meta SET version = 0");
    await reindex();

    const [row] = await db.query(
      "SELECT COUNT(*) AS n FROM raw WHERE host = 'archived'",
      z.object({ n: z.bigint() }),
    );
    expect(Number(row?.n)).toBe(0);
  }, 30_000);
});

describe("memory on large transcript lines", () => {
  // A session of screenshots: 60 lines of 2 MB, 120 MB in all.
  beforeEach(async () => {
    await db.run(`INSERT INTO raw
      SELECT 'local', UNNEST(pinned_columns(line)), '/heavy/screenshots.jsonl', i, line
      FROM (
        SELECT i, (
          '{"type":"user","sessionId":"screenshots","uuid":"shot-' || i || '",'
          || '"message":{"role":"user","content":[{"type":"tool_result",'
          || '"tool_use_id":"shot-tool-' || i || '","content":[{"type":"image",'
          || '"source":{"type":"base64","data":"' || repeat('A', 2000000) || '"}}]}]}}'
        )::JSON AS line
        FROM range(60) t(i)
      )`);
  });

  it("projects pinned columns from large lines", async () => {
    await db.run("SET memory_limit = '768MB'");
    const [row] = await db.query(
      `SELECT COUNT(p.type) AS n FROM (
         SELECT pinned_columns(data) AS p FROM raw WHERE session_id = 'screenshots'
       )`,
      z.object({ n: z.bigint() }),
    );
    expect(Number(row?.n)).toBe(60);
  });

  it("leaves sessions outside the scope unparsed when rebuilding content_items", async () => {
    // Parsing the screenshots alone would need more than this.
    await db.run("SET memory_limit = '512MB'");
    await db.run("DELETE FROM content_item_scope");
    await db.run(`INSERT INTO content_item_scope
      SELECT DISTINCT host, session_id FROM raw WHERE session_id <> 'screenshots' LIMIT 1`);
    await db.run("INSERT INTO content_items SELECT * FROM content_item_rows()");
    const [row] = await db.query(
      "SELECT COUNT(*) AS n FROM content_items WHERE session_id = 'screenshots'",
      z.object({ n: z.bigint() }),
    );
    expect(Number(row?.n)).toBe(0);
  });

  it("parses each content item once when rebuilding search_items", async () => {
    await db.run("DELETE FROM raw");
    await db.run(`INSERT INTO content_items BY NAME
      SELECT 'local' AS host, 'shots' AS session_id, '/heavy/shots.jsonl' AS source_file,
        'tool_result' AS type, 'shot-' || i AS tool_use_id,
        ('{"type":"tool_result","content":[{"type":"text","text":"shot"},'
          || '{"type":"image","source":{"data":"' || repeat('A', 2000000) || '"}}]}')::JSON AS data
      FROM range(20) t(i)`);
    await db.run("CHECKPOINT");
    await db.run("INSERT INTO content_item_scope VALUES ('local', 'shots')");
    await db.run("SET memory_limit = '768MB'");
    await db.run("INSERT INTO search_items SELECT * FROM search_item_rows()");
    const [row] = await db.query(
      "SELECT COUNT(*) AS n FROM search_items WHERE session_id = 'shots'",
      z.object({ n: z.bigint() }),
    );
    expect(Number(row?.n)).toBe(20);
  });
});

describe("compactDatabase", () => {
  it("rewrites the file preserving tables, views, and macros", async () => {
    const [before] = await db.query("SELECT COUNT(*) AS n FROM raw", z.object({ n: z.bigint() }));
    db.close();

    await compactDatabase(tmpDir);

    db = await getDb(tmpDir);
    const [after] = await db.query("SELECT COUNT(*) AS n FROM raw", z.object({ n: z.bigint() }));
    expect(after?.n).toBe(before?.n);
    // sessions exercises both a view and the project_id macro.
    const sessions = await db.query(
      "SELECT session_id FROM sessions",
      z.object({ session_id: z.string() }),
    );
    expect(sessions.length).toBeGreaterThan(0);
  });
});

describe("storage version", () => {
  const storage = (table: string) =>
    db.query(
      `SELECT DISTINCT compression FROM pragma_storage_info('${table}') WHERE column_name = 'data'`,
      z.object({ compression: z.string() }),
    );

  const version = async () =>
    (
      await db.query(
        "SELECT tags['storage_version'] AS v FROM duckdb_databases() WHERE database_name = current_database()",
        z.object({ v: z.string() }),
      )
    )[0]?.v;

  it("creates the index at STORAGE_VERSION, which a CLI older than the writer can open", async () => {
    expect(await version()).toBe(`${STORAGE_VERSION}+`);
  });

  it("compacts a file in an older format into one that stores long strings with ZSTD", async () => {
    // Only long lines, since the compressor picks per segment and short ones favor
    // dictionary encodings.
    await db.run("DELETE FROM raw");
    await db.run(
      `INSERT INTO raw (host, source_file, source_line, data)
       SELECT 'local', '/long.jsonl', i, json_object('text', repeat('long line ', 2000) || i)
       FROM range(20) t(i)`,
    );
    // A legacy raw predates rawDdl's forced ZSTD, which v1.0.0 storage rejects, and
    // CREATE TABLE AS drops it.
    await db.run("CREATE OR REPLACE TABLE raw AS SELECT * FROM raw");
    await db.run(`ATTACH '${join(tmpDir, "legacy.duckdb")}' AS legacy (STORAGE_VERSION 'v1.0.0')`);
    await db.run("COPY FROM DATABASE session TO legacy");
    await db.run("DETACH legacy");
    db.close();
    await $`mv ${join(tmpDir, "legacy.duckdb")} ${sessionDbPath(tmpDir)}`.quiet();

    db = await getDb(tmpDir);
    expect(await version()).toBe("v1.0.0+");
    expect((await storage("raw")).map((r) => r.compression)).not.toContain("ZSTD");
    db.close();

    await compactDatabase(tmpDir);

    db = await getDb(tmpDir);
    expect(await version()).toBe("v1.2.0+");
    expect((await storage("raw")).map((r) => r.compression)).toContain("ZSTD");
  });

  const rawDataCompressions = async () =>
    (
      await db.query(
        `SELECT DISTINCT compression FROM pragma_storage_info('raw')
         WHERE column_name = 'data' AND segment_type <> 'VALIDITY'`,
        z.object({ compression: z.string() }),
      )
    ).map((r) => r.compression);

  it("stores raw.data with ZSTD at any line length", async () => {
    await db.run("CHECKPOINT");
    expect(await rawDataCompressions()).toEqual(["ZSTD"]);
  });

  it("re-encodes a raw built without ZSTD, keeping its rows and derived tables", async () => {
    const count = async () =>
      (await db.query("SELECT COUNT(*) AS n FROM raw", z.object({ n: z.bigint() })))[0]?.n;
    const viewsHash = async () =>
      (
        await db.query(
          "SELECT views_hash FROM index_meta",
          z.object({ views_hash: z.string().nullable() }),
        )
      )[0]?.views_hash;
    const before = await count();
    const hash = await viewsHash();
    await db.run("CREATE OR REPLACE TABLE raw AS SELECT * FROM raw");
    await db.run("CHECKPOINT");
    expect(await rawDataCompressions()).not.toEqual(["ZSTD"]);

    expect(await ensureSchema(db)).toBe(false);
    expect(await rawDataCompressions()).toEqual(["ZSTD"]);
    expect(await count()).toBe(before);
    expect(await viewsHash()).toBe(hash);
  });
});

describe("source_line", () => {
  it("numbers ingested rows 1..N per file", async () => {
    const rows = await db.query(
      `SELECT source_file, COUNT(*) AS n, MIN(source_line) AS lo,
              MAX(source_line) AS hi, COUNT(DISTINCT source_line) AS d
       FROM raw WHERE host = 'local' GROUP BY source_file`,
      z.object({
        source_file: z.string(),
        n: z.bigint(),
        lo: z.bigint(),
        hi: z.bigint(),
        d: z.bigint(),
      }),
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(Number(row.lo)).toBe(1);
      expect(Number(row.hi)).toBe(Number(row.n));
      expect(Number(row.d)).toBe(Number(row.n));
    }
  });
});

describe("attribution and skill-activity query", () => {
  it("exposes attribution on tool_calls", async () => {
    const [row] = await db.query(
      "SELECT attribution_skill FROM tool_calls WHERE tool_id = 'hk-write-1'",
      z.object({ attribution_skill: z.string() }),
    );
    expect(row?.attribution_skill).toBe("writing:writing");
  });

  it("aggregates attributed work and tokens per skill", async () => {
    const rows = await runQuery(
      db,
      "skill-activity",
      z.object({ skill: z.string(), assistant_turns: z.bigint() }),
      filterParams(),
    );
    const writing = rows.find((r) => r.skill === "writing:writing");
    expect(Number(writing?.assistant_turns)).toBeGreaterThanOrEqual(1);
  });
});

describe("skill-auto-vs-explicit query", () => {
  const Split = z.object({
    skill_name: z.string(),
    model_auto: z.bigint(),
    chained: z.bigint(),
    explicit: z.bigint(),
    total: z.bigint(),
  });
  type Split = z.infer<typeof Split>;

  it("counts a Skill call carrying args as model routing, not an explicit invocation", async () => {
    const rows = await runQuery(
      db,
      "skill-auto-vs-explicit",
      Split,
      filterParams({ min_calls: null }),
    );
    const peer = rows.find((r) => r.skill_name === "review:peer");
    // Both review:peer calls pass args and neither was typed as a slash command.
    expect(Number(peer?.model_auto)).toBe(2);
    expect(Number(peer?.chained)).toBe(0);
  });

  it("counts a typed slash command as explicit and a skill-attributed call as chained", async () => {
    const rows = await runQuery(
      db,
      "skill-auto-vs-explicit",
      Split,
      filterParams({ min_calls: null }),
    );
    const peer = rows.find((r) => r.skill_name === "review:peer");
    expect(Number(peer?.explicit)).toBe(1);
    const create = rows.find((r) => r.skill_name === "pull-request:create");
    expect(Number(create?.model_auto)).toBe(1);
    expect(Number(create?.chained)).toBe(1);
    expect(Number(create?.explicit)).toBe(0);
  });

  it("credits a bare command to an unnamespaced skill, not a namespaced sibling", async () => {
    const rows = await runQuery(
      db,
      "skill-auto-vs-explicit",
      Split,
      filterParams({ min_calls: null }),
    );
    const solo = rows.find((r) => r.skill_name === "solo");
    expect(Number(solo?.explicit)).toBe(1);
    expect(Number(solo?.total)).toBe(2);
    // A bare `/peer` cannot invoke `review:peer`, so only the namespaced marker counts.
    const peer = rows.find((r) => r.skill_name === "review:peer");
    expect(Number(peer?.explicit)).toBe(1);
  });
});

describe("plan_calls view and plans query", () => {
  it("classifies a redirected plan as outcome=redirected with plan_seq=1", async () => {
    const rows = await db.query(
      "SELECT session_id, outcome, plan_seq, plan_chars, plan_file FROM plan_calls WHERE session_id = 'plan-session' ORDER BY plan_seq",
      z.object({
        session_id: z.string(),
        outcome: z.string(),
        plan_seq: z.bigint(),
        plan_chars: z.bigint(),
        plan_file: z.string(),
      }),
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]?.outcome).toBe("redirected");
    expect(Number(rows[0]?.plan_seq)).toBe(1);
    expect(Number(rows[0]?.plan_chars)).toBeGreaterThan(0);
    expect(rows[0]?.plan_file).toContain("plan-session");
  });

  it("classifies the second plan (after approval) as outcome=approved with plan_seq=2", async () => {
    const rows = await db.query(
      "SELECT outcome, plan_seq FROM plan_calls WHERE session_id = 'plan-session' ORDER BY plan_seq",
      z.object({ outcome: z.string(), plan_seq: z.bigint() }),
    );
    expect(rows[1]?.outcome).toBe("approved");
    expect(Number(rows[1]?.plan_seq)).toBe(2);
  });

  it("aggregates plan_sessions with correct counts and replan tier", async () => {
    const [row] = await db.query(
      "SELECT plan_count, redirect_count, approved_count FROM plan_sessions WHERE session_id = 'plan-session'",
      z.object({ plan_count: z.bigint(), redirect_count: z.bigint(), approved_count: z.bigint() }),
    );
    expect(Number(row?.plan_count)).toBe(2);
    expect(Number(row?.redirect_count)).toBe(1);
    expect(Number(row?.approved_count)).toBe(1);
  });

  it("tiers the session as replan in plan_sessions", async () => {
    const rows = await db.query(
      "SELECT session_id, replan_tier, plan_count FROM plan_sessions",
      z.object({ session_id: z.string(), replan_tier: z.string(), plan_count: z.bigint() }),
    );
    const row = rows.find((r) => r.session_id === "plan-session");
    expect(row).toBeDefined();
    expect(row?.replan_tier).toBe("replan");
    expect(Number(row?.plan_count)).toBe(2);
  });

  it("classifies a terminal rejection with no edits after as outcome=handoff", async () => {
    // handoff-session ends on a rejected plan followed only by a Read, the
    // reject-and-handoff workflow (implement from the plan file in a fresh session).
    const rows = await db.query(
      "SELECT outcome FROM plan_calls WHERE session_id = 'handoff-session'",
      z.object({ outcome: z.string() }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.outcome).toBe("handoff");
  });

  it("classifies the 'approved exiting plan mode' wording as outcome=approved", async () => {
    // The harness has shipped more than one approval string. Matching only "approved
    // your plan" dropped this one into 'unknown', which reads as a plan the user never
    // approved. A new wording should fail here rather than silently misclassify.
    const rows = await db.query(
      "SELECT outcome FROM plan_calls WHERE session_id = 'plan-approve-variant-session'",
      z.object({ outcome: z.string() }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.outcome).toBe("approved");
  });

  it("keeps a terminal rejection followed by file edits as outcome=redirected", async () => {
    const rows = await db.query(
      "SELECT outcome FROM plan_calls WHERE session_id = 'plan-abandon-session'",
      z.object({ outcome: z.string() }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.outcome).toBe("redirected");
  });

  it("counts handoffs separately from redirects in plan_sessions", async () => {
    const [row] = await db.query(
      "SELECT redirect_count, handoff_count FROM plan_sessions WHERE session_id = 'handoff-session'",
      z.object({ redirect_count: z.bigint(), handoff_count: z.bigint() }),
    );
    expect(Number(row?.redirect_count)).toBe(0);
    expect(Number(row?.handoff_count)).toBe(1);
  });

  it("tiers a handoff-only session as single, keyed on mid-session redirects", async () => {
    const rows = await db.query(
      "SELECT session_id, replan_tier, handoff_count FROM plan_sessions",
      z.object({ session_id: z.string(), replan_tier: z.string(), handoff_count: z.bigint() }),
    );
    const handoff = rows.find((r) => r.session_id === "handoff-session");
    expect(handoff?.replan_tier).toBe("single");
    expect(Number(handoff?.handoff_count)).toBe(1);
  });
});

describe("plan-iterations query", () => {
  // plan-iterations-session presents three plans: A,B,C (rejected) -> A,B,C,D,E
  // (rejected, append-only) -> A,D,F (approved, a real prune). Exercises growth,
  // carry-over, and removal in the same session.
  const PlanIterationRow = z.object({
    sid: z.string(),
    plan_seq: z.bigint(),
    outcome: z.string(),
    lines_added: z.bigint().nullable(),
    lines_removed: z.bigint().nullable(),
    lines_carried: z.bigint().nullable(),
    carry_over_ratio: z.number().nullable(),
    secs_since_prev: z.bigint().nullable(),
    secs_to_first_plan: z.bigint().nullable(),
    human_msgs: z.bigint(),
  });
  type PlanIterationRow = z.infer<typeof PlanIterationRow>;

  async function planIterationRows() {
    const rows = await runQuery(db, "plan-iterations", PlanIterationRow, {
      after_date: null,
      before_date: null,
      project: null,
      host: null,
      min_plans: "1",
    });
    return rows
      .filter((r) => r.sid === "plan-ite")
      .toSorted((a, b) => Number(a.plan_seq) - Number(b.plan_seq));
  }

  it("leaves growth/removal/carry-over and secs_since_prev null on the first present", async () => {
    const rows = await planIterationRows();
    expect(rows).toHaveLength(3);
    const first = rows[0];
    expect(first?.outcome).toBe("redirected");
    expect(first?.lines_added).toBeNull();
    expect(first?.lines_removed).toBeNull();
    expect(first?.lines_carried).toBeNull();
    expect(first?.carry_over_ratio).toBeNull();
    expect(first?.secs_since_prev).toBeNull();
  });

  it("measures append-only growth on the second present: added 2, removed 0, carried 3, ratio 0.60", async () => {
    const rows = await planIterationRows();
    const second = rows[1];
    expect(second?.outcome).toBe("redirected");
    expect(Number(second?.lines_added)).toBe(2);
    expect(Number(second?.lines_removed)).toBe(0);
    expect(Number(second?.lines_carried)).toBe(3);
    expect(second?.carry_over_ratio).toBe(0.6);
    expect(Number(second?.secs_since_prev)).toBe(300);
  });

  it("measures a real prune on the third present: added 1, removed 3, carried 2", async () => {
    const rows = await planIterationRows();
    const third = rows[2];
    expect(third?.outcome).toBe("approved");
    expect(Number(third?.lines_added)).toBe(1);
    expect(Number(third?.lines_removed)).toBe(3);
    expect(Number(third?.lines_carried)).toBe(2);
    expect(Number(third?.secs_since_prev)).toBe(300);
  });

  it("reports secs_to_first_plan from the plan-mode record and human_msgs from last-prompt records, repeated on every row", async () => {
    const rows = await planIterationRows();
    for (const row of rows) {
      expect(Number(row.secs_to_first_plan)).toBe(300);
      expect(Number(row.human_msgs)).toBe(2);
    }
  });

  it("excludes sessions below min_plans threshold", async () => {
    const rows = await runQuery(db, "plan-iterations", PlanIterationRow, {
      after_date: null,
      before_date: null,
      project: null,
      host: null,
      min_plans: "4",
    });
    expect(rows.find((r) => r.sid === "plan-ite")).toBeUndefined();
  });
});

describe("replayed line dedupe", () => {
  // replay.jsonl duplicates its tool_use, tool_result, and hook attachment lines
  // verbatim (same uuid) further down the file, the rewind/resume replay shape.
  it("keeps one content_items row per replayed tool_use and tool_result", async () => {
    const uses = await db.query(
      "SELECT COUNT(*) AS n FROM content_items WHERE type = 'tool_use' AND id = 'rp-tool-1'",
      z.object({ n: z.bigint() }),
    );
    expect(Number(uses[0]?.n)).toBe(1);
    const results = await db.query(
      "SELECT COUNT(*) AS n FROM content_items WHERE type = 'tool_result' AND tool_use_id = 'rp-tool-1'",
      z.object({ n: z.bigint() }),
    );
    expect(Number(results[0]?.n)).toBe(1);
  });

  it("keeps one tool_calls row per replayed tool_use", async () => {
    const rows = await db.query(
      "SELECT COUNT(*) AS n FROM tool_calls WHERE tool_id = 'rp-tool-1'",
      z.object({ n: z.bigint() }),
    );
    expect(Number(rows[0]?.n)).toBe(1);
  });

  it("keeps one hook_events row per replayed hook attachment", async () => {
    const rows = await db.query(
      "SELECT COUNT(*) AS n FROM hook_events WHERE session_id = 'replay-session' AND kind = 'hook_blocking_error'",
      z.object({ n: z.bigint() }),
    );
    expect(Number(rows[0]?.n)).toBe(1);
  });
});

describe("stop-hook-noop-detector query", () => {
  const NoopRow = z.object({
    command: z.string(),
    fires: z.bigint(),
    total_ms: z.bigint(),
    events: z.bigint(),
    with_stdout: z.bigint(),
    with_decision: z.bigint(),
    nonzero_exit: z.bigint(),
    blocks: z.bigint(),
    gated_stops: z.bigint(),
  });

  async function detect() {
    const rows = await runQuery(db, "stop-hook-noop-detector", NoopRow, filterParams());
    return new Map(rows.map((r) => [r.command, r]));
  }

  it("surfaces a hook that fires and writes nothing to the attachment channel", async () => {
    // oxlint-disable-next-line no-template-curly-in-string -- the fixture records the hook command unexpanded, so the key must match it.
    const silent = (await detect()).get("bun ${CLAUDE_PLUGIN_ROOT}/hooks/silent-stop.ts");
    expect(silent).toBeDefined();
    expect(Number(silent?.fires)).toBe(2);
    expect(Number(silent?.total_ms)).toBe(82);
    expect(Number(silent?.events)).toBe(0);
    expect(Number(silent?.with_stdout)).toBe(0);
    expect(Number(silent?.blocks)).toBe(0);
  });

  it("pairs a rostered hook with the attachments it wrote", async () => {
    const test = (await detect()).get("make test-unit");
    expect(Number(test?.fires)).toBe(1);
    expect(Number(test?.events)).toBe(1);
  });

  it("counts blocking errors so a Stop gate is not a noop candidate", async () => {
    // A blocking error predating the payload's command groups under the bare hook name,
    // and the roster names the hook that ran rather than the event, so it matches no fires.
    const gate = (await detect()).get("Stop");
    expect(gate).toBeDefined();
    expect(Number(gate?.fires)).toBe(0);
    expect(Number(gate?.blocks)).toBe(Number(gate?.events));
    expect(Number(gate?.blocks)).toBeGreaterThan(0);
  });

  it("attributes a Stop block to the hook named inside its blockingError payload", async () => {
    // oxlint-disable-next-line no-template-curly-in-string -- the fixture records the hook command unexpanded, so the key must match it.
    const gate = (await detect()).get("bun ${CLAUDE_PLUGIN_ROOT}/hooks/density.ts");
    expect(gate).toBeDefined();
    expect(Number(gate?.fires)).toBe(1);
    expect(Number(gate?.blocks)).toBe(1);
  });

  it("marks the hooks that ran at a gated Stop, since the gate names no command", async () => {
    const rows = await detect();
    // Both rostered hooks share the blocked Stop's toolUseID. `silent-stop` also fires at
    // an ungated Stop, so a silent hook that may be the gate is distinguishable from one
    // that never ran at a blocked Stop.
    // oxlint-disable-next-line no-template-curly-in-string -- the fixture records the hook command unexpanded, so the key must match it.
    expect(Number(rows.get("bun ${CLAUDE_PLUGIN_ROOT}/hooks/silent-stop.ts")?.gated_stops)).toBe(1);
    expect(Number(rows.get("make test-unit")?.gated_stops)).toBe(1);
  });

  it("excludes a queued prompt the harness re-injected at Stop", async () => {
    expect((await detect()).has("monitor CI until it goes green")).toBe(false);
  });
});

describe("busy-minutes query", () => {
  it("joins the busiest minute to the session working then and its tagged CPU", async () => {
    const rows = await runQuery(
      db,
      "busy-minutes",
      z.object({
        minute: z.coerce.date().transform((date) => date.toISOString()),
        busy_pct: z.number(),
        top_groups: z.string().nullable(),
        session_id: z.string().nullable(),
        calls: z.coerce.number(),
        commands: z.string().nullable(),
        agent_cpu_s: z.number().nullable(),
      }),
      { osquery_dir: osqueryFixtureDir, limit: "1" },
    );
    expect(rows).toMatchInlineSnapshot(`
      [
        {
          "agent_cpu_s": 30,
          "busy_pct": 95,
          "calls": 2,
          "commands": "npm test",
          "minute": "2024-01-17T14:02:00.000Z",
          "session_id": "tools-session",
          "top_groups": "node 0.4",
        },
      ]
    `);
  });
});

describe("plan-sections query", () => {
  const plansGlob = join(plansFixtureDir, "*.md");
  const featurePlan = join(plansFixtureDir, "feature-plan.md");

  const Section = z.object({
    session_id: z.string().nullable(),
    outcome: z.string().nullable(),
    title: z.string(),
    level: z.number(),
    file_path: z.string(),
  });
  type Section = z.infer<typeof Section>;

  beforeEach(async () => {
    await loadExtensions(db);
  });

  async function insertDiskPlan() {
    // A plan_calls row whose planFilePath points at an on-disk fixture, so its
    // sections join to session context. content_items rebuilds from raw on rebuildViews.
    const assistant = JSON.stringify({
      type: "assistant",
      sessionId: "disk-plan-session",
      cwd: "/Users/test/project",
      timestamp: "2026-02-01T10:00:00.000Z",
      message: {
        role: "assistant",
        content: [
          {
            type: "tool_use",
            id: "disk-plan-1",
            name: "ExitPlanMode",
            input: { plan: "# Feature Plan", planFilePath: featurePlan },
          },
        ],
        usage: { input_tokens: 10, output_tokens: 5 },
      },
    });
    const result = JSON.stringify({
      type: "user",
      sessionId: "disk-plan-session",
      timestamp: "2026-02-01T10:01:00.000Z",
      message: {
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: "disk-plan-1",
            content: "User has approved your plan. You can now start coding.",
          },
        ],
      },
    });
    for (const [type, line, ts] of [
      ["assistant", assistant, "2026-02-01T10:00:00"],
      ["user", result, "2026-02-01T10:01:00"],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- rows insert in fixture order on one connection so the assertions see a fixed layout.
      await db.run(
        `INSERT INTO raw (host, session_id, type, project_path, timestamp, data)
         VALUES ('local', 'disk-plan-session', $type, '/Users/test/project',
                 $ts::TIMESTAMP, $line::JSON)`,
        { type, ts, line },
      );
    }
    await rebuildViews(db);
  }

  it("parses one row per section with level and title", async () => {
    const rows = await runQuery(db, "plan-sections", Section, { plans_glob: plansGlob });
    const feature = rows.filter((r) => r.file_path === featurePlan);
    expect(feature.map((r) => r.title)).toEqual([
      "Feature Plan",
      "Context",
      "Plan",
      "Queue Sizing",
      "Verification",
    ]);
    expect(feature.find((r) => r.title === "Queue Sizing")?.level).toBe(3);
  });

  it("finds plans whose sections lack a Verification heading", async () => {
    const rows = await runQuery(db, "plan-sections", Section, { plans_glob: plansGlob });
    const byFile = new Map<string, Set<string>>();
    for (const r of rows) {
      if (!byFile.has(r.file_path)) {
        byFile.set(r.file_path, new Set());
      }
      byFile.get(r.file_path)!.add(r.title);
    }
    const missing = [...byFile.entries()]
      .filter(([, titles]) => !titles.has("Verification"))
      .map(([file]) => file);
    expect(missing).toContain(join(plansFixtureDir, "quick-plan.md"));
    expect(missing).not.toContain(featurePlan);
  });

  it("joins sections to the session that produced the plan", async () => {
    await insertDiskPlan();
    const rows = await runQuery(db, "plan-sections", Section, { plans_glob: plansGlob });

    const feature = rows.filter((r) => r.file_path === featurePlan);
    expect(feature.length).toBeGreaterThan(0);
    for (const r of feature) {
      expect(r.session_id).toBe("disk-plan-session");
      expect(r.outcome).toBe("approved");
    }

    // quick-plan.md has no matching plan_calls row, so the LEFT JOIN leaves it null.
    const quick = rows.filter((r) => r.file_path === join(plansFixtureDir, "quick-plan.md"));
    expect(quick.length).toBeGreaterThan(0);
    for (const r of quick) {
      expect(r.session_id).toBeNull();
    }
  });

  it("omits a plan whose planFilePath does not exist on disk (cross-host/deleted)", async () => {
    // The plan-session fixture's planFilePath is /Users/test/.claude/plans/plan-session.md,
    // outside the glob. The LEFT JOIN from sections means that plan yields no section rows.
    const rows = await runQuery(db, "plan-sections", Section, { plans_glob: plansGlob });
    expect(rows.some((r) => r.session_id === "plan-session")).toBe(false);
  });
});

describe("skill-config-vs-observed query", () => {
  const SkillRow = z.object({
    source: z.string(),
    skill_name: z.string(),
    description_chars: z.bigint(),
    disable_model_invocation: z.boolean(),
    calls: z.bigint(),
    sessions: z.bigint(),
    last_seen: z.date().nullable(),
    typed: z.bigint(),
  });
  type SkillRow = z.infer<typeof SkillRow>;

  beforeEach(async () => {
    await loadExtensions(db);
  });

  async function skillRows(overrides: Record<string, string | null> = {}) {
    return runQuery(
      db,
      "skill-config-vs-observed",
      SkillRow,
      filterParams({
        skill: null,
        plugin_skill_glob: join(skillsFixtureDir, "cache/*/*/*/skills/*/SKILL.md"),
        user_skill_glob: join(skillsFixtureDir, "user/*/SKILL.md"),
        project_skill_glob: join(skillsFixtureDir, "project/*/SKILL.md"),
        ...overrides,
      }),
    );
  }

  it("counts observed calls for a plugin skill, pinning one cache copy", async () => {
    const rows = await skillRows();
    const peer = rows.filter((r) => r.skill_name === "review:peer");
    expect(peer).toHaveLength(1);
    expect(peer[0]?.source).toBe("plugin:test-marketplace/review");
    expect(Number(peer[0]?.calls)).toBe(2);
    expect(Number(peer[0]?.sessions)).toBe(1);
    expect(peer[0]?.last_seen).not.toBeNull();
  });

  it("counts a typed slash command for a skill the model never loads", async () => {
    const rows = await skillRows();
    const typedOnly = rows.find((r) => r.skill_name === "typed-only");
    expect(Number(typedOnly?.calls)).toBe(0);
    expect(Number(typedOnly?.typed)).toBe(1);
    expect(typedOnly?.disable_model_invocation).toBe(true);
  });

  it("counts a typed slash command alongside observed calls without inflating them", async () => {
    const rows = await skillRows();
    const peer = rows.find((r) => r.skill_name === "review:peer");
    // A bare `/peer` is also in the fixture and must not land here: pre-aggregating typed
    // counts keeps them off the observed join, which would otherwise multiply calls.
    expect(Number(peer?.typed)).toBe(1);
    expect(Number(peer?.calls)).toBe(2);
  });

  it("credits a bare typed command to the entry skill it can invoke", async () => {
    const rows = await skillRows();
    const solo = rows.find((r) => r.skill_name === "solo:solo");
    expect(Number(solo?.typed)).toBe(1);
    expect(Number(solo?.calls)).toBe(1);
  });

  it("reports zero typed for a skill that is never called and never typed", async () => {
    const rows = await skillRows();
    const never = rows.find((r) => r.skill_name === "never-used");
    expect(Number(never?.calls)).toBe(0);
    expect(Number(never?.typed)).toBe(0);
  });

  it("counts a name at the full length budget, once across a replayed line", async () => {
    const rows = await skillRows();
    const long = rows.find((r) => r.skill_name.length === 64);
    expect(long).toBeDefined();
    expect(Number(long?.typed)).toBe(1);
  });

  it("ignores a marker quoted in prose or dumped into a tool result", async () => {
    const rows = await skillRows();
    const typedOnly = rows.find((r) => r.skill_name === "typed-only");
    // The fixture quotes `/typed-only` twice more, mid-sentence and inside a tool result.
    expect(Number(typedOnly?.typed)).toBe(1);
  });

  it("lets a personal skill shadow a plugin entry skill of the same name", async () => {
    const rows = await skillRows();
    const personal = rows.find((r) => r.skill_name === "twin" && r.source.startsWith("user:"));
    expect(Number(personal?.calls)).toBe(1);
    expect(Number(personal?.typed)).toBe(1);
    // The plugin's copy answers to `twin:twin` alone, so the bare call and command are
    // the personal skill's and must not be counted twice.
    const plugin = rows.find((r) => r.skill_name === "twin:twin");
    expect(Number(plugin?.calls)).toBe(0);
    expect(Number(plugin?.typed)).toBe(0);
  });

  it("matches bare observed calls to an entry skill (plugin = skill)", async () => {
    const rows = await skillRows();
    const solo = rows.find((r) => r.skill_name === "solo:solo");
    expect(Number(solo?.calls)).toBe(1);
  });

  it("sorts zero-fire skills first across all three sources", async () => {
    const rows = await skillRows();
    const zero = rows.filter((r) => Number(r.calls) === 0).map((r) => r.skill_name);
    expect(
      ["review:inbox", "never-used", "scratch"].filter((name) => !zero.includes(name)),
    ).toEqual([]);
    expect(rows.slice(0, zero.length).every((r) => Number(r.calls) === 0)).toBe(true);

    const never = rows.find((r) => r.skill_name === "never-used");
    expect(never?.source).toBe("user:~/.claude/skills");
    expect(never?.disable_model_invocation).toBe(true);
    expect(never?.last_seen).toBeNull();
    expect(Number(never?.sessions)).toBe(0);
    expect(Number(never?.description_chars)).toBeGreaterThan(0);
  });

  it("filters configured names by skill glob", async () => {
    const rows = await skillRows({ skill: "review:*" });
    expect(rows.map((r) => r.skill_name).toSorted()).toEqual(["review:inbox", "review:peer"]);
  });
});

describe("index-health query", () => {
  const projectsGlob = join(fixturesDir, "**", "*.jsonl");

  const Health = z.object({
    check_name: z.string(),
    status: z.string(),
    subject: z.string(),
    detail: z.string(),
  });
  type Health = z.infer<typeof Health>;

  function healthParams(overrides: Record<string, string | null> = {}) {
    return {
      projects_glob: projectsGlob,
      min_active_days: null,
      new_days: null,
      stale_days: null,
      deny_window_days: null,
      ...overrides,
    };
  }

  it("alerts when recovered hook denies outnumber the denies hook_events recorded", async () => {
    // A window wide enough to cover the whole fixture corpus, so the check reads the
    // same rows regardless of when the newest fixture record is dated.
    const rows = await runQuery(
      db,
      "index-health",
      Health,
      healthParams({ deny_window_days: "100000" }),
    );
    const deny = rows.find((r) => r.check_name === "hook-deny-invisible");
    expect(deny?.status).toBe("alert");
    expect(deny?.subject).toBe("7 denies recovered");
    expect(deny?.detail).toContain("git:block-default-branch-commit (5)");
    expect(deny?.detail).toContain("user:worktree (1)");
    // Recovered via the harness's PreToolUse:<Tool> hook error: prefix (hk-deny-3).
    expect(deny?.detail).toContain("pull-request:validate-body (1)");
    // Subagent denies stay in the count (hook_events misses them too) but are broken
    // out, so a reader knows the total is not all main-thread friction.
    expect(deny?.detail).toContain("3 of the recovered denies were a subagent");
  });

  it("flags a kind that went silent beyond its own historical gap", async () => {
    const rows = await runQuery(db, "index-health", Health, healthParams());
    const silent = rows.filter((r) => r.check_name === "stream-silent");
    expect(silent.map((r) => r.subject)).toEqual(["attachment:health-quiet"]);
    expect(silent[0]?.status).toBe("alert");
    expect(silent[0]?.detail).toContain("worst historical gap 1");
  });

  it("classifies a silent kind with a live successor field as migrated, not dead", async () => {
    const rows = await runQuery(db, "index-health", Health, healthParams());
    const migrated = rows.filter((r) => r.check_name === "stream-migrated");
    expect(migrated.map((r) => r.subject)).toEqual(["system:api_error"]);
    expect(migrated[0]?.status).toBe("info");
    expect(migrated[0]?.detail).toContain("isApiErrorMessage");
    expect(migrated[0]?.detail).toContain("still arriving");
  });

  it("reports a kind first seen late in the corpus as new, not kinds as old as the index", async () => {
    const rows = await runQuery(db, "index-health", Health, healthParams());
    const fresh = rows.filter((r) => r.check_name === "stream-new");
    expect(fresh.map((r) => r.subject)).toEqual(["attachment:health-fresh"]);
    expect(fresh[0]?.status).toBe("info");
  });

  it("alerts on a path a view reads that no indexed line carries", async () => {
    const rows = await runQuery(db, "index-health", Health, healthParams());
    const dead = rows.filter((r) => r.check_name === "path-dead").map((r) => r.subject);
    // The fixtures carry no `slug`, which `records` reads, and do carry `promptSource`.
    expect(dead).toContain("$.slug");
    expect(dead).not.toContain("$.promptSource");
    expect(rows.find((r) => r.subject === "$.slug")?.status).toBe("alert");
  });

  it("summarizes kinds whose rows carry no timestamp", async () => {
    const rows = await runQuery(db, "index-health", Health, healthParams());
    const nullTs = rows.find((r) => r.check_name === "null-timestamp-kinds");
    expect(nullTs?.status).toBe("info");
    // The detail names only the largest kinds, so assert its shape rather than a
    // ranking any new timestamp-less fixture would reshuffle.
    expect(nullTs?.detail).toMatch(/^\d+ rows carry no timestamp .* largest: [\w-]+ \(\d+\)/);
  });

  it("reports the corpus window per host and no disk gap when the glob matches", async () => {
    const rows = await runQuery(db, "index-health", Health, healthParams());
    const windows = rows.filter((r) => r.check_name === "corpus-window");
    expect(windows.map((r) => r.subject)).toEqual(["local"]);
    expect(rows.some((r) => r.check_name === "disk-not-indexed")).toBe(false);
    expect(rows.some((r) => r.check_name === "indexed-not-on-disk")).toBe(false);
  });

  it("alerts on disk files missing from the index", async () => {
    const extraDir = join(tmpDir, "extra-projects", "-Users-test-extra");
    mkdirSync(extraDir, { recursive: true });
    await Bun.write(
      join(extraDir, "unindexed.jsonl"),
      '{"type":"user","message":{"role":"user","content":"hi"},"sessionId":"extra","timestamp":"2024-02-01T00:00:00.000Z","uuid":"ex-1"}\n',
    );
    const rows = await runQuery(
      db,
      "index-health",
      Health,
      healthParams({ projects_glob: join(tmpDir, "extra-projects", "**", "*.jsonl") }),
    );
    const missing = rows.find((r) => r.check_name === "disk-not-indexed");
    expect(missing?.status).toBe("alert");
    expect(missing?.subject).toBe("1 files");
    expect(missing?.detail).toContain("unindexed.jsonl");
    // With the glob pointed away from the fixtures, every indexed file reads as deleted.
    expect(rows.find((r) => r.check_name === "indexed-not-on-disk")?.status).toBe("info");
  });

  it("alerts on an imported host whose newest record lags the corpus", async () => {
    const staleProjects = join(importsDir, "stale", "projects", "-Users-test-stale");
    mkdirSync(staleProjects, { recursive: true });
    await Bun.write(
      join(staleProjects, "old.jsonl"),
      '{"type":"user","message":{"role":"user","content":"old work"},"sessionId":"stale-session","timestamp":"2023-12-01T00:00:00.000Z","uuid":"st-1"}\n',
    );
    await Bun.write(
      join(importsDir, "stale", "manifest.json"),
      `${JSON.stringify({
        host: "stale",
        source: "stale:.claude/projects/",
        imported_at: "2024-01-01T00:00:00Z",
        policy: { block_egress: true },
      })}\n`,
    );
    await reindex();
    const rows = await runQuery(db, "index-health", Health, healthParams());
    const staleness = rows.filter((r) => r.check_name === "host-staleness");
    // exactly the imported host: local never alerts, its remediation (re-sync)
    // does not apply
    expect(staleness.map((r) => r.subject)).toEqual(["stale"]);
    expect(staleness[0]?.status).toBe("alert");
    expect(staleness[0]?.detail).toContain("days behind the corpus");
  });

  async function refreshRuns(...runs: [string, number][]) {
    const env = { CLAUDE_CONFIG_DIR: join(tmpDir, "config") };
    for (const [outcome, ms] of runs) {
      // oxlint-disable-next-line no-await-in-loop -- appends to one file in order.
      await emit({ event: "refresh", ok: outcome !== "error", ms, detail: { outcome } }, env);
    }
    await ensureTelemetry(db, join(tmpDir, "config", "projects"), "local");
    const rows = await runQuery(db, "index-health", Health, healthParams());
    return rows.find((r) => r.check_name === "refresh-health");
  }

  it("alerts on a refresh that yielded the write lock", async () => {
    const row = await refreshRuns(["indexed", 1200], ["lock-yield", 5], ["stamp-fresh", 2]);
    expect(row).toMatchObject({ status: "alert", subject: "3 refreshes" });
    expect(row?.detail).toContain("indexing p90 1200 ms");
  });

  it("alerts on a slow indexing p90 and reports fast runs as info", async () => {
    expect((await refreshRuns(["indexed", 45_000]))?.status).toBe("alert");
    await rm(join(tmpDir, "config"), { recursive: true });
    await db.run("DELETE FROM mod_events");
    expect((await refreshRuns(["indexed", 800], ["stamp-fresh", 2]))?.status).toBe("info");
  });
});

describe("cli-health query", () => {
  const Row = z.object({
    program: z.string(),
    calls: z.bigint(),
    error_pct: z.number(),
    hidden_error_pct: z.number(),
    p50_gap_s: z.number(),
    retry_pct: z.number().nullable(),
    followup_pct: z.number().nullable(),
    top_errors: z.array(z.string()).nullable(),
  });

  // One Bash call at `at` seconds past noon and its result two seconds later.
  function bashCall(id: string, at: number, command: string, result: string, isError = false) {
    const ts = (s: number) => new Date(Date.UTC(2026, 9, 1, 12, 0, s)).toISOString();
    const base = { sessionId: "cli-session", cwd: "/Users/test/cli" };
    return [
      {
        ...base,
        type: "assistant",
        uuid: `${id}-use`,
        timestamp: ts(at),
        message: {
          role: "assistant",
          content: [{ type: "tool_use", id, name: "Bash", input: { command } }],
        },
      },
      {
        ...base,
        type: "user",
        uuid: `${id}-result`,
        timestamp: ts(at + 2),
        message: {
          role: "user",
          content: [{ type: "tool_result", tool_use_id: id, content: result, is_error: isError }],
        },
      },
    ];
  }

  async function health() {
    const projects = join(importsDir, "cli", "projects", "-Users-test-cli");
    mkdirSync(projects, { recursive: true });
    const lines = [
      {
        type: "user",
        sessionId: "cli-session",
        cwd: "/Users/test/cli",
        uuid: "cli-prompt",
        timestamp: "2026-10-01T11:59:00.000Z",
        message: { role: "user", content: "check" },
      },
      ...bashCall(
        "b1",
        0,
        "cd /tmp && D=/x/session.duckdb; duckdb -readonly $D -c 'SELECT 1 AS first'",
        'Parser Error: syntax error at or near "first"\nLINE 1: SELECT 1 AS first',
      ),
      ...bashCall("b2", 30, "duckdb -readonly /x/session.duckdb -c 'SELECT 1 AS n'", "1"),
      ...bashCall("b3", 60, "FOO=1 /usr/bin/git status", "fatal: not a git repository", true),
      ...bashCall("b4", 400, "cd /src 2>/dev/null && git log -1", "abc123"),
      ...bashCall(
        "b5",
        500,
        'cd "$HOME/src" && rg -n foo(',
        "Exit code 2\nrg: regex parse error",
        true,
      ),
      ...bashCall(
        "b6",
        600,
        "cd '/a b'\ngrep -r x .",
        "a.ts: IO Error: Failed to create directory",
      ),
    ];
    await Bun.write(
      join(projects, "cli.jsonl"),
      `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`,
    );
    await Bun.write(
      join(importsDir, "cli", "manifest.json"),
      `${JSON.stringify({ host: "cli", source: "cli:.claude/projects/", imported_at: "2026-10-02T00:00:00Z", policy: {} })}\n`,
    );
    await reindex();
    const rows = await runQuery(
      db,
      "cli-health",
      Row,
      filterParams({ host: "cli", min_calls: "1" }),
    );
    return new Map(rows.map((r) => [r.program, r]));
  }

  it("counts an SQL error behind a zero exit as hidden, past cd hops and assignments", async () => {
    const duckdb = (await health()).get("duckdb");
    expect(duckdb).toMatchObject({
      calls: 2n,
      error_pct: 0,
      hidden_error_pct: 50,
      retry_pct: 100,
      followup_pct: 0,
    });
    expect(duckdb?.top_errors).toEqual(['Parser Error: syntax error at or near "first" (1)']);
    expect(duckdb?.p50_gap_s).toBe(2);
  });

  it("strips path prefixes and counts a retry only within two minutes", async () => {
    const git = (await health()).get("git");
    expect(git).toMatchObject({ calls: 2n, error_pct: 50, hidden_error_pct: 0, retry_pct: 0 });
    expect(git?.top_errors).toEqual(["fatal: not a git repository (1)"]);
  });

  it("strips quoted and newline-ended cd hops and reads past an exit code line", async () => {
    const programs = await health();
    expect([...programs.keys()].toSorted()).toEqual(["duckdb", "git", "grep", "rg"]);
    expect(programs.get("rg")?.top_errors).toEqual(["rg: regex parse error (1)"]);
    // An error mid-output is a match, not a hidden failure.
    expect(programs.get("grep")?.hidden_error_pct).toBe(0);
  });
});

describe("cost-rate macros", () => {
  it.each<[string, number, number]>([
    ["claude-fable-5", 10, 50],
    ["claude-mythos-1", 10, 50],
    ["claude-opus-5", 5, 25],
    ["claude-opus-5[1m]", 5, 25],
    ["claude-opus-4-8", 5, 25],
    ["claude-sonnet-5", 3, 15],
    ["claude-haiku-4", 1, 5],
    ["claude-haiku-4-5", 1, 5],
    ["claude-haiku-5-5", 0.1, 0.5],
    ["claude-opus-5-5", 4, 20],
    ["claude-opus-5-5[1m]", 4, 20],
    ["claude-sonnet-5-5", 2, 10],
    ["some-unknown-model", 5, 25],
  ])("rates %s at input %d / output %d per MTok", async (model, input, output) => {
    const [row] = await db.query(
      "SELECT model_input_rate($m) AS i, model_output_rate($m) AS o",
      z.object({ i: z.number(), o: z.number() }),
      { m: model },
    );
    expect(Number(row?.i)).toBe(input);
    expect(Number(row?.o)).toBe(output);
  });
});

describe("model_family macro", () => {
  it.each<[string, string]>([
    ["claude-fable-5", "fable"],
    ["claude-mythos-1", "fable"],
    ["claude-opus-5", "opus"],
    ["claude-opus-5[1m]", "opus"],
    ["claude-opus-4-8", "opus"],
    ["opus", "opus"],
    ["claude-sonnet-5", "sonnet"],
    ["claude-haiku-4", "haiku"],
    ["claude-haiku-5-5", "haiku"],
    ["claude-opus-5-5", "opus"],
    ["claude-sonnet-5-5", "sonnet"],
    ["some-unknown-model", "other"],
  ])("collapses %s to %s", async (model, family) => {
    const [row] = await db.query("SELECT model_family($m) AS f", z.object({ f: z.string() }), {
      m: model,
    });
    expect(row?.f).toBe(family);
  });

  it("returns NULL for a NULL model", async () => {
    const [row] = await db.query(
      "SELECT model_family(NULL) AS f",
      z.object({ f: z.string().nullable() }),
    );
    expect(row?.f).toBeNull();
  });
});

describe("message_usage cost columns and usage queries", () => {
  const OPUS = "claude-opus-4-8";

  // One assistant message with known usage. The cost math the queries apply:
  // input*in_rate + cache_5m*1.25*in + cache_1h*2*in + cache_read*0.1*in + output*out_rate,
  // all per MTok. For opus (in 5, out 25) with the values below that is
  // (1000*5 + 2000*1.25*5 + 3000*2*5 + 10000*0.1*5 + 2000*25) / 1e6 = 0.1025 -> 0.10.
  function assistantLine(opts: {
    session: string;
    id: string;
    ts: string;
    sidechain: boolean;
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    c1h: number;
    c5m: number;
  }): string {
    return JSON.stringify({
      type: "assistant",
      sessionId: opts.session,
      cwd: "/Users/test/usage-proj",
      timestamp: `${opts.ts}.000Z`,
      isSidechain: opts.sidechain,
      uuid: opts.id,
      message: {
        id: opts.id,
        role: "assistant",
        model: OPUS,
        content: [{ type: "text", text: "x" }],
        usage: {
          input_tokens: opts.input,
          output_tokens: opts.output,
          cache_read_input_tokens: opts.cacheRead,
          cache_creation_input_tokens: opts.cacheWrite,
          cache_creation: {
            ephemeral_1h_input_tokens: opts.c1h,
            ephemeral_5m_input_tokens: opts.c5m,
          },
        },
      },
    });
  }

  async function insertUsage(session: string) {
    const rows = [
      {
        id: `${session}-a`,
        ts: "2026-03-01T10:00:00",
        sidechain: false,
        input: 1000,
        output: 2000,
        cacheRead: 10_000,
        cacheWrite: 5000,
        c1h: 3000,
        c5m: 2000,
      },
      // A sidechain message with no usage: it lifts msgs and sidechain_share but adds
      // nothing to the bucket cost, keeping the expected total exact.
      {
        id: `${session}-b`,
        ts: "2026-03-01T10:05:00",
        sidechain: true,
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        c1h: 0,
        c5m: 0,
      },
    ];
    let line = 1;
    for (const r of rows) {
      // oxlint-disable-next-line no-await-in-loop -- rows insert in fixture order on one connection so source_line stays deterministic.
      await db.run(
        `INSERT INTO raw
         SELECT 'local', UNNEST(pinned_columns(line)), $source_file, $source_line, line
         FROM (SELECT $line::JSON AS line)`,
        {
          source_file: `/Users/test/usage-proj/${session}.jsonl`,
          source_line: String(line++),
          line: assistantLine({ session, ...r }),
        },
      );
    }
    await db.run("DELETE FROM meta");
    await rebuildViews(db);
  }

  it("exposes the TTL split and sidechain/source_file columns on message_usage", async () => {
    await insertUsage("usage-cols-session");
    const [row] = await db.query(
      "SELECT cache_1h_tokens, cache_5m_tokens, is_sidechain, source_file FROM message_usage WHERE message_id = 'usage-cols-session-a'",
      z.object({
        cache_1h_tokens: z.bigint(),
        cache_5m_tokens: z.bigint(),
        is_sidechain: z.boolean(),
        source_file: z.string(),
      }),
    );
    expect(Number(row?.cache_1h_tokens)).toBe(3000);
    expect(Number(row?.cache_5m_tokens)).toBe(2000);
    expect(row?.is_sidechain).toBe(false);
    expect(row?.source_file).toContain("usage-cols-session.jsonl");
  });

  it("usage-timeline buckets the session with exact cost and shape signals", async () => {
    await insertUsage("usage-timeline-session");
    const rows = await runQuery(
      db,
      "usage-timeline",
      z.object({
        msgs: z.bigint(),
        cost_usd_est: z.number(),
        cache_miss_ratio: z.number(),
        max_context_tokens: z.bigint(),
        sidechain_share: z.number(),
        top_model: z.string(),
      }),
      {
        session: "usage-timeline-session",
        host: null,
        bucket_minutes: null,
      },
    );
    expect(rows).toHaveLength(1);
    const [b] = rows;
    expect(Number(b?.msgs)).toBe(2);
    expect(b?.cost_usd_est).toBe(0.1);
    expect(b?.cache_miss_ratio).toBe(0.33);
    expect(Number(b?.max_context_tokens)).toBe(16_000);
    expect(b?.sidechain_share).toBe(0.5);
    expect(b?.top_model).toBe(OPUS);
  });

  it("usage-spikes ranks the burn window with its repo", async () => {
    await insertUsage("usage-spikes-session");
    const rows = await runQuery(
      db,
      "usage-spikes",
      z.object({
        session_id: z.string(),
        repo: z.string().nullable(),
        msgs: z.bigint(),
        cost_usd_est: z.number(),
      }),
      {
        after_date: null,
        before_date: null,
        project: null,
        host: null,
        bucket_minutes: null,
        limit: null,
      },
    );
    const mine = rows.find((r) => r.session_id === "usage-spikes-session");
    expect(mine).toBeDefined();
    expect(mine?.repo).toBe("usage-proj");
    expect(Number(mine?.msgs)).toBe(2);
    expect(mine?.cost_usd_est).toBe(0.1);
  });

  it("top-sessions ranks the session by cost with host and repo", async () => {
    await insertUsage("top-sessions-session");
    const rows = await runQuery(
      db,
      "top-sessions",
      z.object({
        session_id: z.string(),
        host: z.string(),
        repo: z.string().nullable(),
        msgs: z.bigint(),
        cost_usd_est: z.number(),
      }),
      {
        after_date: null,
        host: null,
      },
    );
    const mine = rows.find((r) => r.session_id === "top-sessions-session");
    expect(mine).toBeDefined();
    expect(mine?.host).toBe("local");
    expect(mine?.repo).toBe("usage-proj");
    expect(Number(mine?.msgs)).toBe(2);
    expect(mine?.cost_usd_est).toBe(0.1);
  });
});

describe("memory-loads query", () => {
  const home = "/Users/test";
  const widget = `${home}/src/acme/widget`;

  function memoryLine(session: string, cwd: string, file: string, body: string, scope = "Project") {
    return {
      type: "attachment",
      sessionId: session,
      cwd,
      uuid: `${session}:${file}`,
      timestamp: "2026-03-01T10:00:00.000Z",
      attachment: {
        type: "nested_memory",
        path: file,
        displayPath: file,
        content: {
          path: file,
          type: scope,
          content: body,
          rawContent: `---\npaths: ["**"]\n---\n${body}`,
        },
      },
    };
  }

  beforeEach(async () => {
    const testing = "one two three four";
    const loads: [string, string, string, string, string?][] = [
      ["mem-main", widget, `${widget}/.claude/rules/testing.md`, testing],
      ["mem-main", widget, `${widget}/src/agents/CLAUDE.md`, "nested memory"],
      [
        "mem-local",
        `${widget}/.worktrees/b1/sub`,
        `${widget}/.worktrees/b1/.claude/rules/testing.md`,
        testing,
      ],
      [
        "mem-local",
        `${widget}/.worktrees/b1/sub`,
        `${widget}/.worktrees/b1/src/agents/CLAUDE.md`,
        "nested memory",
      ],
      [
        "mem-container",
        `${home}/src/.worktrees/acme/widget/b2`,
        `${home}/src/.worktrees/acme/widget/b2/.claude/rules/testing.md`,
        testing,
      ],
      [
        "mem-herdr",
        `${home}/.herdr/worktrees/widget/b3`,
        `${home}/.herdr/worktrees/widget/b3/.claude/rules/testing.md`,
        testing,
      ],
      ["mem-sibling", `${widget}.b4`, `${widget}.b4/.claude/rules/testing.md`, testing],
      [
        "mem-harness",
        `${widget}/.claude/worktrees/b5`,
        `${widget}/.claude/worktrees/b5/.claude/rules/style.md`,
        Array.from({ length: 40 }, () => "w").join(" "),
      ],
      ["mem-main", widget, `${home}/.claude/rules/shell.md`, "a b c", "User"],
      [
        "mem-dotted",
        `${home}/src/other/widget.io`,
        `${home}/src/other/widget.io/.claude/rules/testing.md`,
        "one two three four five",
      ],
    ];
    const lines = loads.map(([session, cwd, file, body, scope]) =>
      memoryLine(session, cwd, file, body, scope),
    );
    await db.run(
      `INSERT INTO raw
       SELECT 'local', UNNEST(pinned_columns(value)),
         '${home}/.claude/projects/memory/' || (value->>'$.sessionId') || '.jsonl',
         key::BIGINT + 1, value
       FROM json_each($lines::JSON)`,
      { lines: JSON.stringify(lines) },
    );
    await rebuildViews(db);
  });

  it("folds every worktree layout onto one repo-relative row, ranked by total words", async () => {
    const rows = await runQuery(
      db,
      "memory-loads",
      z.object({
        host: z.string(),
        repo: z.string(),
        path: z.string(),
        loads: z.bigint(),
        sessions: z.bigint(),
        words_per_load: z.number(),
        bytes_per_load: z.number(),
        total_words: z.bigint(),
      }),
      { ...filterParams(), limit: null },
    );
    expect(
      rows.map((r) => ({
        host: r.host,
        repo: r.repo,
        path: r.path,
        loads: Number(r.loads),
        sessions: Number(r.sessions),
        words_per_load: r.words_per_load,
        total_words: Number(r.total_words),
      })),
    ).toEqual([
      {
        host: "local",
        repo: "widget",
        path: ".claude/rules/style.md",
        loads: 1,
        sessions: 1,
        words_per_load: 40,
        total_words: 40,
      },
      {
        host: "local",
        repo: "widget",
        path: ".claude/rules/testing.md",
        loads: 5,
        sessions: 5,
        words_per_load: 4,
        total_words: 20,
      },
      {
        host: "local",
        repo: "widget.io",
        path: ".claude/rules/testing.md",
        loads: 1,
        sessions: 1,
        words_per_load: 5,
        total_words: 5,
      },
      {
        host: "local",
        repo: "widget",
        path: "src/agents/CLAUDE.md",
        loads: 2,
        sessions: 2,
        words_per_load: 2,
        total_words: 4,
      },
      {
        host: "local",
        repo: "~",
        path: "~/.claude/rules/shell.md",
        loads: 1,
        sessions: 1,
        words_per_load: 3,
        total_words: 3,
      },
    ]);
    expect(rows[1]?.bytes_per_load).toBe("one two three four".length);
  });

  it("filters to one repo by its folded name, keeping user-scope memory", async () => {
    const rows = await runQuery(db, "memory-loads", z.object({ repo: z.string() }), {
      ...filterParams({ project: "other" }),
      limit: null,
    });
    expect(rows.map((r) => r.repo)).toEqual(["~"]);
  });
});

describe("field registry", () => {
  let projects: string;
  const at = (day: number) => new Date(Date.UTC(2026, 0, day, 12)).toISOString();
  const line = (day: number, extra: JsonObject = {}) =>
    `${JSON.stringify({
      type: "user",
      sessionId: "field-session",
      cwd: "/Users/test/fields",
      timestamp: at(day),
      version: day < 10 ? "2.1.1" : "2.1.2",
      message: { role: "user", content: "hi" },
      ...extra,
    })}\n`;
  const file = (name: string) => join(projects, "-Users-test-fields", name);
  const refresh = () => ensureIndex(db, { projectsDir: projects, importsDir });

  async function paths(where: string) {
    return db.query(
      `SELECT type, path, n, first_ts, first_version FROM fields WHERE ${where} ORDER BY type, path`,
      z.object({
        type: z.string(),
        path: z.string(),
        n: z.bigint(),
        first_ts: z.date(),
        first_version: z.string().nullable(),
      }),
    );
  }

  // Rows file_fields holds that a full rebuild would not, plus the reverse. field_rows
  // builds the files in field_scope, so every file goes in it.
  async function driftFromFullRebuild(): Promise<number> {
    await db.run("DELETE FROM field_scope");
    await db.run("INSERT INTO field_scope SELECT DISTINCT host, source_file FROM raw");
    const [row] = await db.query(
      `SELECT COUNT(*) AS n FROM (
         (FROM file_fields EXCEPT ALL FROM field_rows())
         UNION ALL
         (FROM field_rows() EXCEPT ALL FROM file_fields)
       )`,
      z.object({ n: z.bigint() }),
    );
    return Number(row?.n);
  }

  beforeEach(() => {
    projects = join(tmpDir, "field-projects");
  });

  it("records each path two levels down, with message.usage and maps collapsed", async () => {
    await Bun.write(
      file("shapes.jsonl"),
      [
        line(1),
        `${JSON.stringify({ type: "custom-title", sessionId: "field-session", customTitle: "t" })}\n`,
        line(12, {
          type: "assistant",
          message: { role: "assistant", content: [], usage: { input_tokens: 1, speed: "fast" } },
          wireToolInputs: { toolu_01AbC1234567890xyz: { command: "ls" } },
        }),
      ].join(""),
    );
    await refresh();

    const rows = await paths("path LIKE '$.message.usage.%' OR path LIKE '$.wire%'");
    expect(rows.map((r) => r.path)).toEqual([
      "$.message.usage.input_tokens",
      "$.message.usage.speed",
      "$.wireToolInputs",
      "$.wireToolInputs.*",
    ]);
    expect(rows[0]).toMatchObject({ n: 1n, first_version: "2.1.2" });
    // A line with no timestamp takes its file's earliest.
    const [title] = await paths("path = '$.customTitle'");
    expect(title?.first_ts).toEqual(new Date(at(1)));
  });

  it("replaces only a changed file's rows, matching a full rebuild", async () => {
    await Bun.write(file("a.jsonl"), line(1));
    await Bun.write(file("b.jsonl"), line(2, { onlyInB: true }));
    await refresh();

    await Bun.write(file("a.jsonl"), line(1) + line(3, { brandNew: 1 }));
    const result = await refresh();
    const scope = await db.query(
      "SELECT source_file FROM field_scope",
      z.object({ source_file: z.string() }),
    );
    expect(scope).toEqual([{ source_file: file("a.jsonl") }]);
    expect(result.fieldsNew).toBe(1);
    expect((await paths("path = '$.brandNew'")).map((r) => r.n)).toEqual([1n]);
    expect((await paths("path = '$.sessionId'")).map((r) => r.n)).toEqual([3n]);
    expect(await driftFromFullRebuild()).toBe(0);
  });

  it("drops a removed file's counts and the paths only it carried", async () => {
    await Bun.write(file("a.jsonl"), line(1));
    await Bun.write(file("b.jsonl"), line(2, { onlyInB: true }));
    await refresh();

    await rm(file("b.jsonl"));
    const result = await refresh();
    expect(result.fieldsGone).toBe(1);
    expect(await paths("path = '$.onlyInB'")).toEqual([]);
    expect((await paths("path = '$.sessionId'")).map((r) => r.n)).toEqual([1n]);
    expect(await driftFromFullRebuild()).toBe(0);
  });

  describe("field-drift query", () => {
    const Drift = z.object({
      change: z.string(),
      field: z.string(),
      n: z.bigint(),
      first_seen: z.string(),
      last_seen: z.string(),
      first_version: z.string().nullable(),
    });
    const params = (overrides: Record<string, string | null> = {}) => ({
      new_days: null,
      cutoff_date: "2026-01-10",
      min_rows: "1",
      host: null,
      ...overrides,
    });

    beforeEach(async () => {
      await Bun.write(
        file("drift.jsonl"),
        [
          line(1, { oldField: 1, toolUseResult: { a: 1 } }),
          line(12, {
            effortHint: "high",
            toolDenialKind: "rule",
            toolUseResult: { fooBar: 1 },
            wireToolInputs: { toolu_01AbC1234567890xyz: {} },
          }),
          line(13, { effortHint: "low" }),
          // A kind first written after the cutoff is stream-new's, not one new field each.
          line(12, { type: "api-request", params: { model: "m" } }),
        ].join(""),
      );
      await refresh();
    });

    it("reports fields that started and stopped on a kind written on both sides", async () => {
      const rows = await runQuery(db, "field-drift", Drift, params());
      expect(rows.map((r) => [r.change, r.field])).toEqual([
        ["new", "user:$.effortHint"],
        ["new", "user:$.wireToolInputs"],
        ["dead", "user:$.oldField"],
      ]);
      expect(rows[0]).toMatchObject({ n: 2n, first_seen: "2026-01-12", first_version: "2.1.2" });
    });

    it("skips triaged paths and new paths a view already reads", async () => {
      const fields = (await runQuery(db, "field-drift", Drift, params())).map((r) => r.field);
      expect(fields).not.toContain("user:$.toolDenialKind");
      expect(fields).not.toContain("user:$.toolUseResult.fooBar");
      expect(fields).not.toContain("user:$.toolUseResult.a");
      expect(fields).not.toContain("user:$.wireToolInputs.*");
    });

    it("honors min_rows", async () => {
      const rows = await runQuery(db, "field-drift", Drift, params({ min_rows: "2" }));
      expect(rows.map((r) => r.field)).toEqual(["user:$.effortHint"]);
    });
  });
});

describe("schema map", () => {
  it("stays in step with views.sql, so the injected fallback is never stale", async () => {
    const rows = await db.query(
      `
      SELECT table_name, list(column_name ORDER BY ordinal_position) AS cols
      FROM information_schema.columns
      WHERE table_name IN (${SURFACES.map((s) => `'${s}'`).join(", ")})
      GROUP BY table_name
    `,
      SurfaceColumns,
    );
    const live = renderMap(rows);

    // Regenerate with UPDATE_SCHEMA_MAP=1 after changing a projected column.
    if (process.env.UPDATE_SCHEMA_MAP !== undefined) {
      await Bun.write(FALLBACK_PATH, `${live}\n`);
    }

    expect(live).toBe((await Bun.file(FALLBACK_PATH).text()).trim());

    // An index missing a surface must reach the fallback rather than inject a map that
    // silently omits it.
    expect(() => renderMap(rows.filter((row) => row.table_name !== "content_items"))).toThrow(
      /content_items/,
    );
  });

  it("falls back to the committed map when the index cannot be reached", async () => {
    const dataDir = process.env.CLAUDE_SESSION_INDEX_DIR;
    process.env.CLAUDE_SESSION_INDEX_DIR = join(tmpDir, "absent");
    try {
      const lines = (await schemaMap()).split("\n");
      expect(lines.map((line) => line.split(":")[0])).toEqual([...SURFACES]);
    } finally {
      if (dataDir === undefined) {
        delete process.env.CLAUDE_SESSION_INDEX_DIR;
      } else {
        process.env.CLAUDE_SESSION_INDEX_DIR = dataDir;
      }
    }
  });
});

describe("native harness fields", () => {
  const base = { sessionId: "native-session", cwd: "/Users/test/native" };
  let second = 0;
  const ts = () => new Date(Date.UTC(2026, 9, 10, 12, 0, second++)).toISOString();

  function use(id: string, name: string, input: JsonObject) {
    return {
      ...base,
      type: "assistant",
      uuid: `${id}-use`,
      timestamp: ts(),
      message: { role: "assistant", content: [{ type: "tool_use", id, name, input }] },
    };
  }

  function result(id: string, content: string, extra: JsonObject = {}) {
    return {
      ...base,
      type: "user",
      uuid: `${id}-result`,
      timestamp: ts(),
      message: {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: id, content, is_error: extra.is_error ?? true },
        ],
      },
      ...extra,
    };
  }

  function text(id: string, value: string) {
    return {
      ...base,
      type: "user",
      uuid: id,
      timestamp: ts(),
      message: { role: "user", content: [{ type: "text", text: value }] },
    };
  }

  function hook(id: string, attachment: JsonObject) {
    return { ...base, type: "attachment", uuid: id, timestamp: ts(), attachment };
  }

  const rejectHook = { decision: "reject", source: "hook", reasonType: "hook" };
  const lines = [
    text("n-prompt", "start"),
    use("n1", "Bash", { command: "rm -rf build" }),
    result("n1", "PreToolUse:Bash hook error: No deleting build output", {
      toolDenialKind: "permission-rule",
      permissionDecision: rejectHook,
    }),
    use("n2", "Bash", { command: "curl example.com" }),
    result("n2", "Permission to use Bash has been denied.", {
      toolDenialKind: "permission-rule",
      permissionDecision: { decision: "reject", source: "config", reasonType: "rule" },
    }),
    use("n3", "Bash", { command: "git commit -m x" }),
    result("n3", "PreToolUse:Bash hook error: Cannot commit directly to main", {
      toolDenialKind: "permission-rule",
    }),
    use("n8", "Bash", { command: "gh pr create --body x" }),
    result("n8", "PreToolUse:Bash hook error: Vale found 1 alert in this text.", {
      toolDenialKind: "permission-rule",
      permissionDecision: rejectHook,
    }),
    use("n4", "Bash", { command: "make" }),
    result("n4", "ok", {
      is_error: false,
      permissionDecision: { decision: "accept", source: "user_temporary" },
    }),
    use("n5", "ExitPlanMode", { plan: "do it" }),
    result("n5", "PreToolUse:ExitPlanMode hook error: Plan too long", {
      toolDenialKind: "permission-rule",
      permissionDecision: rejectHook,
    }),
    text("n-peer", "Another Claude session sent a message: status?"),
    text("n-int", "[Request interrupted by user]"),
    use("n6", "Bash", { command: "cat log" }),
    result("n6", "line\n[Request interrupted by user]", { is_error: false }),
    hook("n-success", {
      type: "hook_success",
      hookName: "PreToolUse:Edit",
      hookEvent: "PreToolUse",
      toolUseID: "n7",
      command: "lint.sh",
      stdout:
        '{\n  "hookSpecificOutput": {\n    "permissionDecision": "ask",\n    "additionalContext": "use tabs"\n  }\n}',
    }),
    hook("n-context", {
      type: "hook_additional_context",
      hookName: "PreToolUse:Edit",
      hookEvent: "PreToolUse",
      toolUseID: "n7",
      content: ["use tabs"],
    }),
  ];

  beforeEach(async () => {
    const projects = join(importsDir, "native", "projects", "-Users-test-native");
    mkdirSync(projects, { recursive: true });
    await Bun.write(
      join(projects, "native.jsonl"),
      `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`,
    );
    await Bun.write(
      join(importsDir, "native", "manifest.json"),
      `${JSON.stringify({ host: "native", source: "native:.claude/projects/", imported_at: "2026-10-11T00:00:00Z", policy: {} })}\n`,
    );
    await reindex();
  });

  it("finds hook denies by field, then prefix, and never a config reject", async () => {
    const rows = await db.query(
      "SELECT tool_use_id, hook_name, deny_source FROM hook_denies WHERE host = 'native' ORDER BY tool_use_id",
      z.object({ tool_use_id: z.string(), hook_name: z.string(), deny_source: z.string() }),
    );
    expect(rows).toEqual([
      { tool_use_id: "n1", hook_name: "(unmapped)", deny_source: "field" },
      { tool_use_id: "n3", hook_name: "git:block-default-branch-commit", deny_source: "prefix" },
      { tool_use_id: "n5", hook_name: "(unmapped)", deny_source: "field" },
      { tool_use_id: "n8", hook_name: "writing:lint", deny_source: "field" },
    ]);
  });

  it("carries the permission decision, approvals included", async () => {
    const rows = await db.query(
      "SELECT tool_id, denial_kind, decision, decision_source FROM permission_requests WHERE host = 'native' ORDER BY tool_id",
      z.object({
        tool_id: z.string(),
        denial_kind: z.string().nullable(),
        decision: z.string().nullable(),
        decision_source: z.string().nullable(),
      }),
    );
    expect(rows.find((r) => r.tool_id === "n4")).toEqual({
      tool_id: "n4",
      denial_kind: null,
      decision: "accept",
      decision_source: "user_temporary",
    });
    expect(rows.find((r) => r.tool_id === "n2")?.decision_source).toBe("config");
  });

  it("marks a plan the gate refused as denied", async () => {
    const [row] = await db.query(
      "SELECT outcome FROM plan_calls WHERE host = 'native'",
      z.object({ outcome: z.string() }),
    );
    expect(row?.outcome).toBe("denied");
  });

  it("marks a peer session's message as system text", async () => {
    const [row] = await db.query(
      "SELECT is_system FROM text_content WHERE host = 'native' AND raw_text LIKE 'Another Claude%'",
      z.object({ is_system: z.boolean() }),
    );
    expect(row?.is_system).toBe(true);
  });

  it("counts interruptions from text items, not tool results quoting them", async () => {
    const rows = await runQuery(
      db,
      "activity",
      z.object({ signal: z.string(), count: z.bigint() }),
      filterParams({ host: "native" }),
    );
    expect(rows.find((r) => r.signal === "interruptions")?.count).toBe(1n);
  });

  it("parses pretty-printed stdout and counts injected context once", async () => {
    const rows = await db.query(
      "SELECT kind, decision, additional_context FROM hook_events WHERE host = 'native' ORDER BY kind",
      z.object({
        kind: z.string(),
        decision: z.string().nullable(),
        additional_context: z.string().nullable(),
      }),
    );
    expect(rows).toEqual([
      { kind: "hook_additional_context", decision: null, additional_context: "use tabs" },
      { kind: "hook_success", decision: "ask", additional_context: null },
    ]);
  });
});

// Every named query binds its declared defaults and runs on the fixture index, so a view
// or schema change that breaks a query's SQL fails here. Semantic tests live above. Globs
// point at fixtures, and hook-config-vs-observed reads fixed settings paths no param moves.
const fixtureGlobs: Record<string, string> = {
  frontmatter_glob: join(import.meta.dirname, "..", "SKILL.md"),
  metrics_glob: join(fixturesDir, "..", "hook-metrics", "*.jsonl"),
  log_path: join(fixturesDir, "..", "writing-hooks", "log.jsonl"),
  osquery_dir: osqueryFixtureDir,
  plans_glob: join(plansFixtureDir, "*.md"),
  plugin_skill_glob: join(skillsFixtureDir, "cache/*/*/*/skills/*/SKILL.md"),
  user_skill_glob: join(skillsFixtureDir, "user/*/SKILL.md"),
  project_skill_glob: join(skillsFixtureDir, "project/*/SKILL.md"),
};

describe.each(
  (await loadQueryHeaders()).filter((header) => header.name !== "hook-config-vs-observed"),
)("named query $name", (header) => {
  it("runs with its default params", async () => {
    if (header.extensions.length > 0) {
      await loadExtensions(db);
    }
    const [session] = await db.query(
      "SELECT session_id FROM sessions LIMIT 1",
      z.object({ session_id: z.string() }),
    );
    const value = (param: (typeof header.params)[number]) => {
      if (param.name in fixtureGlobs) {
        return fixtureGlobs[param.name] ?? null;
      }
      if (param.default !== undefined) {
        return String(param.default);
      }
      return param.required === true ? (session?.session_id ?? null) : null;
    };
    const params = Object.fromEntries(header.params.map((param) => [param.name, value(param)]));
    await runQuery(db, header.name, z.record(z.string(), z.unknown()), params);
  });
});
