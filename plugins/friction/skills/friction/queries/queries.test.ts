import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DuckDBInstance } from "@duckdb/node-api";
import type { DuckDBConnection } from "@duckdb/node-api";

// Each case writes synthetic telemetry, runs a source's load.sql and one named
// query exactly as collect.sh does, and compares the rows.

const DAY = "2026-10-20";
// 10:00 on DAY, and the same time the day before. Cases pin the session to UTC.
const T0 = Date.parse("2026-10-20T10:00:00Z") / 1000;
const YESTERDAY = T0 - 86_400;

interface Snapshot {
  name: string;
  t: number;
  rows: Record<string, number | string>[];
}

const pressure = (t: number, load1: number, lvl = 1, cores?: number): Snapshot => ({
  name: "pressure",
  t,
  rows: [
    {
      pressure_level: lvl,
      available_pct: 50,
      swap_used_mb: 0,
      load1,
      ...(cores !== undefined && { cores }),
    },
  ],
});

const proc = (t: number, pid: number, name: string, cpuMs: number, written: number): Snapshot => ({
  name: "procs",
  t,
  rows: [
    {
      pid,
      name,
      cwd: "/tmp",
      start_time: 1,
      footprint: 2 ** 30,
      user_time: cpuMs,
      system_time: 0,
      disk_bytes_written: written,
    },
  ],
});

// Cumulative CPU ticks summed over cores. Each sample adds 100 ticks, `idle` of them idle.
const hostCpu = (idle: number | ((t: number) => number)) => {
  let total = 0;
  let idleTicks = 0;
  return (t: number): Snapshot => {
    total += 100;
    idleTicks += typeof idle === "number" ? idle : idle(t);
    return {
      name: "host_cpu",
      t,
      rows: [{ user: total - idleTicks, nice: 0, system: 0, idle: idleTicks }],
    };
  };
};

const group = (t: number, name: string, threads: number, cpuMs: number): Snapshot => ({
  name: "proc_groups",
  t,
  rows: [
    {
      name,
      processes: 5,
      threads,
      cpu_time: cpuMs,
    },
  ],
});

// One sample every 10 s for `minutes`, starting at `t`.
const every10s = (t: number, minutes: number, make: (t: number) => Snapshot) =>
  Array.from({ length: minutes * 6 }, (_, i) => make(t + i * 10));

async function osquery(snapshots: Snapshot[], query: string, days = 1) {
  const dir = mkdtempSync(join(tmpdir(), "friction-osquery-"));
  const lines = snapshots.map((s) =>
    JSON.stringify({ name: s.name, unixTime: s.t, snapshot: s.rows }),
  );
  await Bun.write(join(dir, "osqueryd.snapshots.log"), `${lines.join("\n")}\n`);
  return run("osquery", query, {
    osquery_dir: `'${dir}'`,
    day: `DATE '${DAY}'`,
    days: `${days}`,
  });
}

let conn: DuckDBConnection;
beforeAll(async () => {
  conn = await (await DuckDBInstance.create(":memory:")).connect();
});
afterAll(() => {
  conn.closeSync();
});

async function run(source: string, query: string, vars: Record<string, string>) {
  // Cases share one in-memory instance, so drop what the last case loaded.
  const tables = [
    "snaps",
    "pressure",
    "cpu",
    "groups",
    "host",
    "host_min",
    "runs",
    "items",
    "tool_uses",
    "tool_results",
  ];
  await conn.run(
    [
      "DROP MACRO IF EXISTS win_start",
      "DROP MACRO IF EXISTS win_end",
      ...tables.map((t) => `DROP TABLE IF EXISTS ${t}`),
    ].join(";\n"),
  );
  const sets = [
    "SET TimeZone = 'UTC';",
    ...Object.entries(vars).map(([k, v]) => `SET VARIABLE ${k} = ${v};`),
  ];
  const dir = join(import.meta.dirname, source);
  await conn.run(sets.join("\n") + (await Bun.file(join(dir, "load.sql")).text()));
  const reader = await conn.runAndReadAll(await Bun.file(join(dir, `${query}.sql`)).text());
  return reader.getRowObjectsJson();
}

describe("osquery", () => {
  test("saturation counts minutes averaging under 10% idle, in the window only", async () => {
    const busy = hostCpu(2);
    const rows = await osquery(
      [
        ...every10s(YESTERDAY, 30, busy),
        ...every10s(T0, 10, busy),
        ...every10s(T0 + 600, 20, hostCpu(50)),
      ],
      "saturation",
    );
    // The first sample has no delta, so minute 0 is saturated from five samples.
    expect(rows).toEqual([{ day: DAY, saturated_mins: "10", min_idle_pct: 2 }]);
  });

  test("saturation averages each minute, so one idle sample neither breaks nor makes it", async () => {
    // Minute 0 averages 8.3% around one 40% sample. Minute 1 holds at 12%.
    const idle = (t: number) => {
      if (t === T0 + 30) {
        return 40;
      }
      return t < T0 + 60 ? 2 : 12;
    };
    const rows = await osquery(every10s(T0 - 10, 2, hostCpu(idle)), "saturation");
    expect(rows).toEqual([{ day: DAY, saturated_mins: "1", min_idle_pct: 8.3 }]);
  });

  test("saturation spans every day in a multi-day window", async () => {
    const rows = await osquery(
      [...every10s(YESTERDAY, 2, hostCpu(1)), ...every10s(T0, 2, hostCpu(40))],
      "saturation",
      2,
    );
    expect(rows.map((r) => [r.day, r.saturated_mins])).toEqual([
      ["2026-10-19", "2"],
      [DAY, "0"],
    ]);
  });

  test("attribution counts saturated minutes within 2 minutes of a job", async () => {
    const rows = await osquery(
      [
        ...every10s(T0, 5, hostCpu(1)),
        ...every10s(T0 + 3600, 5, hostCpu(60)),
        group(T0 + 60, "bun", 60, 1000),
      ],
      "attribution",
    );
    expect(rows).toEqual([
      { day: DAY, saturated: false, mins: "5", pct_with_job: 0 },
      // The job's one sample in minute 1 covers minutes 0 to 3, not 4.
      { day: DAY, saturated: true, mins: "5", pct_with_job: 80 },
    ]);
  });

  test("thread hogs name groups using CPU while it is saturated", async () => {
    const rows = await osquery(
      [
        ...every10s(T0, 2, hostCpu(1)),
        ...every10s(T0, 2, (t) => group(t, "duckdb", 400, (t - T0) * 1000)),
      ],
      "thread-hogs",
    );
    expect(rows).toEqual([{ day: DAY, pname: "duckdb", avg_threads: 400, cpu_minutes: 1.8 }]);
  });

  test("thread hogs drop a delta spanning a gap in the group's samples", async () => {
    const rows = await osquery(
      [
        ...every10s(T0, 11, hostCpu(1)),
        group(T0, "clang", 60, 0),
        group(T0 + 600, "clang", 60, 600_000),
        group(T0 + 610, "clang", 60, 610_000),
      ],
      "thread-hogs",
    );
    expect(rows).toEqual([{ day: DAY, pname: "clang", avg_threads: 60, cpu_minutes: 0.2 }]);
  });

  test("thread hogs are empty before proc_groups exists", async () => {
    expect(await osquery(every10s(T0, 1, hostCpu(1)), "thread-hogs")).toEqual([]);
  });

  test("write rate reports the top writers and their minutes over 4 GiB", async () => {
    const GiB = 2 ** 30;
    const rows = await osquery(
      [
        proc(T0, 7, "bun", 0, 0),
        proc(T0 + 60, 7, "bun", 0, 3 * GiB),
        // Two pids under one name add up within the minute, crossing the line together.
        proc(T0 + 60, 8, "bun", 0, 0),
        proc(T0 + 120, 7, "bun", 0, 6 * GiB),
        proc(T0 + 120, 8, "bun", 0, 1.5 * GiB),
        // Quiet writers still report their peak, so a run shows how close it came.
        proc(T0, 9, "git", 0, 0),
        proc(T0 + 60, 9, "git", 0, GiB / 4),
      ],
      "write-rate",
    );
    expect(rows).toEqual([
      { day: DAY, pname: "bun", heavy_mins: "1", peak_gb_per_min: 4.5 },
      { day: DAY, pname: "git", heavy_mins: "0", peak_gb_per_min: 0.25 },
    ]);
  });

  test("thread hogs ignore threads osquery could not read", async () => {
    const rows = await osquery(
      [...every10s(T0, 1, hostCpu(1)), ...every10s(T0, 1, (t) => group(t, "distnoted", -18, 0))],
      "thread-hogs",
    );
    expect(rows.map((r) => r.avg_threads)).toEqual([null]);
  });

  test("heavy writers count only bytes written inside the window", async () => {
    const GiB = 2 ** 30;
    const rows = await osquery(
      [
        proc(T0 - 86_400 + 3600, 7, "bun", 0, 0),
        proc(T0 - 300, 7, "bun", 0, 5 * GiB),
        proc(T0, 7, "bun", 0, 6 * GiB),
        proc(T0 + 60, 7, "bun", 0, 8 * GiB),
      ],
      "heavy-writers",
    );
    expect(rows).toEqual([{ day: DAY, pname: "bun", cwd: "/tmp", fp_gb: 1, written_gb: 3 }]);
  });

  test("memory reports seconds at level 2 or above", async () => {
    const rows = await osquery(
      [...every10s(T0, 1, (t) => pressure(t, 1, 2)), pressure(T0 + 600, 1, 1)],
      "memory",
    );
    expect(rows).toEqual([{ day: DAY, warn_s: "60", max_swap_mb: 0, min_avail_pct: 50 }]);
  });

  // Each stretch runs `minutes` at a load per core with a fixed idle share.
  type Stretch = [minutes: number, perCore: number, idle: number];
  const stretches = (spans: Stretch[], cores: number | undefined) => {
    const timeline = spans.flatMap(([minutes, perCore, idle]) =>
      Array.from({ length: minutes * 6 }, () => ({ perCore, idle })),
    );
    const cpu = hostCpu((t) => timeline[(t - T0) / 10]?.idle ?? 0);
    return [
      cpu(T0 - 10),
      ...timeline.flatMap(({ perCore }, i) => [
        cpu(T0 + i * 10),
        pressure(T0 + i * 10, perCore * 10, 1, cores),
      ]),
    ];
  };

  test.each<{
    name: string;
    spans: Stretch[];
    cores: number | undefined;
    expected: { remind: number | null; warn: number | null; refuse: number | null; hours: number };
  }>([
    {
      name: "calm machine suggests nothing",
      cores: 10,
      spans: [[60, 0.5, 80]],
      expected: { remind: null, warn: null, refuse: null, hours: 1 },
    },
    {
      name: "busy load with spare CPU suggests remind only",
      cores: 10,
      spans: [
        [120, 1, 70],
        [40, 3, 25],
        [4, 6, 5],
      ],
      expected: { remind: 3, warn: null, refuse: null, hours: 2.7 },
    },
    {
      name: "saturated load suggests all three",
      cores: 10,
      spans: [
        [120, 1, 70],
        [40, 3, 25],
        [30, 6, 5],
      ],
      expected: { remind: 3, warn: 3, refuse: 6, hours: 3.2 },
    },
    {
      name: "samples without a core count are skipped",
      spans: [[60, 6, 5]],
      cores: undefined,
      expected: { remind: null, warn: null, refuse: null, hours: 0 },
    },
  ])("load thresholds: $name", async ({ spans, cores, expected }) => {
    const rows = await osquery(stretches(spans, cores), "load-thresholds");
    expect(rows).toEqual([expected]);
  });
});

describe("atuin", () => {
  const ns = (s: number) => BigInt(Math.round(s * 1e9));

  async function atuin(
    runs: [command: string, exit: number, seconds: number, at?: number, kind?: number][],
    query: string,
  ) {
    const path = join(mkdtempSync(join(tmpdir(), "friction-atuin-")), "history.db");
    const db = new Database(path);
    db.run(
      "CREATE TABLE history (id TEXT, timestamp INTEGER, duration INTEGER, exit INTEGER, command TEXT, deleted_at INTEGER, author_kind INTEGER)",
    );
    const insert = db.prepare("INSERT INTO history VALUES (?, ?, ?, ?, ?, NULL, ?)");
    for (const [i, [command, exit, seconds, at = T0, kind = null]] of runs.entries()) {
      insert.run(String(i), ns(at + i), ns(seconds), exit, command, kind);
    }
    db.close();
    return run("atuin", query, {
      atuin_db: `'${path}'`,
      day: `DATE '${DAY}'`,
      days: "1",
    });
  }

  test("failing flags heads that fail a third of 5+ runs, by command head", async () => {
    const rows = await atuin(
      [
        ["g pull origin main", 1, 1],
        ["g pull origin main", 1, 1],
        ["g pull --rebase", 0, 1],
        ["g pull", 0, 1],
        ["g pull", 0, 1],
        ["ls -la", 0, 0],
        ["imported", -1, 0],
      ],
      "failing",
    );
    expect(rows).toEqual([{ day: DAY, head: "g pull", runs: "5", fail_rate: 0.4 }]);
  });

  test("failing ignores runs outside the window", async () => {
    const rows = await atuin(
      Array.from(
        { length: 6 },
        () => ["cloudsmith auth", 1, 1, YESTERDAY] as [string, number, number, number],
      ),
      "failing",
    );
    expect(rows).toEqual([]);
  });

  test("failing ignores agent-run commands", async () => {
    const rows = await atuin(
      Array.from(
        { length: 6 },
        () => ["bun test", 1, 1, T0, 2] as [string, number, number, number, number],
      ),
      "failing",
    );
    expect(rows).toEqual([]);
  });

  test("slow flags heads whose median run is over 30 s", async () => {
    const rows = await atuin(
      [
        ["dotfiles install", 0, 100],
        ["dotfiles install", 0, 120],
        ["git status", 0, 1],
      ],
      "slow",
    );
    expect(rows).toEqual([
      {
        day: DAY,
        head: "dotfiles install",
        runs: "2",
        median_s: 110,
        total_min: 4,
      },
    ]);
  });
});

describe("transcripts", () => {
  const at = (hour: number) => `${DAY}T${String(hour).padStart(2, "0")}:00:00.000Z`;

  const assistant = (
    session: string,
    hour: number,
    id: string,
    name: string,
    input: Record<string, string>,
  ) => ({
    sessionId: session,
    type: "assistant",
    timestamp: at(hour),
    message: { role: "assistant", content: [{ type: "tool_use", id, name, input }] },
  });

  const result = (
    session: string,
    hour: number,
    id: string,
    content: string,
    denial?: string,
    isError = false,
  ) => ({
    sessionId: session,
    type: "user",
    timestamp: at(hour),
    ...(denial !== undefined && { toolDenialKind: denial }),
    message: {
      role: "user",
      content: [{ type: "tool_result", tool_use_id: id, content, is_error: isError }],
    },
  });

  async function transcripts(lines: object[], query: string) {
    const dir = mkdtempSync(join(tmpdir(), "friction-transcripts-"));
    await Bun.write(
      join(dir, "session", "t.jsonl"),
      lines.map((line) => JSON.stringify(line)).join("\n"),
    );
    return run("transcripts", query, {
      transcripts_dir: `'${dir}'`,
      day: `DATE '${DAY}'`,
      days: "1",
    });
  }

  const classifier = (tag: string) =>
    `Permission for this action was denied by the Claude Code auto mode classifier. Reason: [${tag}]. If you have other tasks`;

  test("denials groups refusals by mechanism, tag, and command head, leaving out hooks and other days", async () => {
    const rows = await transcripts(
      [
        assistant("s1", 10, "a", "Bash", { command: "cd ~/src && mise uninstall node --all" }),
        result(
          "s1",
          10,
          "a",
          classifier("Irreversible Local Destruction"),
          "automode-blocked",
          true,
        ),
        assistant("s2", 11, "b", "Bash", { command: "mise uninstall go" }),
        result(
          "s2",
          11,
          "b",
          classifier("Irreversible Local Destruction"),
          "automode-blocked",
          true,
        ),
        assistant("s1", 12, "c", "Bash", { command: "gh pr create --body x" }),
        result(
          "s1",
          12,
          "c",
          "PreToolUse:Bash hook error: Fix the PR body",
          "permission-rule",
          true,
        ),
        assistant("s1", 13, "d", "Bash", { command: "git status" }),
        result("s1", 13, "d", "clean"),
        {
          ...assistant("s3", 9, "e", "Bash", { command: "rm -rf x" }),
          timestamp: "2026-10-19T09:00:00.000Z",
        },
        {
          ...result(
            "s3",
            9,
            "e",
            classifier("Irreversible Local Destruction"),
            "automode-blocked",
            true,
          ),
          timestamp: "2026-10-19T09:00:00.000Z",
        },
      ],
      "denials",
    );
    expect(rows).toEqual([
      {
        day: DAY,
        kind: "automode-blocked",
        tag: "Irreversible Local Destruction",
        tool: "Bash",
        head: "mise uninstall",
        calls: "2",
        sessions: "2",
      },
    ]);
  });

  test.each<{ name: string; text: string; cause: string; machine: string }>([
    {
      name: "a classifier refusal on the Studio",
      text: "The auto-mode classifier refused it on the Studio:\n```sh\nmise install\n```",
      cause: "automode",
      machine: "studio",
    },
    {
      name: "a sandbox block on the laptop",
      text: "The sandbox blocked the write. On the laptop:\n```\nrsync a b\n```",
      cause: "sandbox",
      machine: "laptop",
    },
    {
      name: "a device the thread cannot reach",
      text: "The laptop isn't linked, so paste this:\n```bash\nls\n```",
      cause: "reach",
      machine: "laptop",
    },
    {
      name: "a step needing the user's credentials",
      text: "It creates the tag, which my access can't do:\n```sh\ngh api x\n```",
      cause: "access",
      machine: "unknown",
    },
  ])("touches reads $name", async ({ text, cause, machine }) => {
    const rows = await transcripts(
      [
        assistant("s1", 10, "a", "mcp__hearthbot__post_message", { text }),
        result("s1", 10, "a", "{}"),
      ],
      "touches",
    );
    expect(rows).toEqual([{ day: DAY, cause, machine, touches: "1", sessions: "1" }]);
  });

  test("touches skips replies the tool rejected and replies with no shell block", async () => {
    const rows = await transcripts(
      [
        assistant("s1", 10, "a", "mcp__hearthbot__post_message", {
          text: "Run this:\n```sh\nls\n```",
        }),
        result("s1", 10, "a", "PreToolUse hook error: Vale found 1 alert", undefined, true),
        assistant("s1", 11, "b", "mcp__hearthbot__post_message", {
          text: "Merged `claude#1` and opened `claude#2`.",
        }),
        result("s1", 11, "b", "{}"),
      ],
      "touches",
    );
    expect(rows).toEqual([]);
  });
});
