-- ---
-- name: busy-minutes
-- reads: disk
-- summary: >-
--   The busiest minutes in osquery's snapshot log. Each lists the process groups
--   using the CPU and the sessions working then, with their tool calls and the CPU
--   of the processes osquery tagged with their session.
-- description: >-
--   Answers what we were doing when the machine got expensive. osquery and the index never
--   share a row: this query joins them by time, and by the `CLAUDE_CODE_SESSION_ID` that
--   osquery's `proc_tags` reads from each process's environment. A minute's busy share is
--   `100 - idle_pct` from `host_cpu`, averaged over its 10 s samples, and the `limit`
--   busiest minutes are kept.
--
--   One row per busy minute and session that had a tool call running or starting in it,
--   plus one row with a NULL `session_id` for a busy minute no session was working in.
--   `calls` counts those tool calls, and `commands` lists each Bash command's program and
--   subcommand. A Bash call started with `run_in_background` returns at once, so
--   the build it starts shows only in the minute it began.
--
--   `agent_cpu_s` is the CPU a session's own processes used in the minute: those tagged with
--   its session, and the Claude Code process that spawned a tagged child. It reads the
--   `procs` snapshot, which keeps only processes above 64 MB, 60 s of CPU, or 256 MB
--   written, so short compiler and test workers fall out of it and show only in
--   `top_groups`. It is NULL for a session with no such process sampled, and the Claude Code
--   process counts only on a machine whose `proc_tags` query records `parent`.
--
--   `top_groups` names the process groups (`proc_groups`, by name) that used the most CPU,
--   in cores. A group's total drops when a member exits, so a minute where many short
--   processes ended undercounts them. osquery runs on this machine, so only `local`
--   sessions join, and a minute whose sessions the index has not refreshed yet reads as
--   unattributed.
-- params:
--   - name: osquery_dir
--     default: '~/.local/state/osquery'
--     meaning: osqueryd's log directory, rotated .zst files included
--   - name: limit
--     default: 20
--     meaning: busy minutes kept, reserved word, so quote the name as SET VARIABLE with double quotes
--   - after_date
--   - before_date
-- ---
WITH bounds AS (
  SELECT
    COALESCE(epoch(TRY_CAST(getvariable('after_date') AS TIMESTAMP)), 0) AS lo,
    COALESCE(epoch(TRY_CAST(getvariable('before_date') AS TIMESTAMP)), 1e12) AS hi
),
snaps AS (
  SELECT s.name, s.unixTime AS t, unnest(s.snapshot) AS j
  FROM read_json(
    COALESCE(TRY_CAST(getvariable('osquery_dir') AS VARCHAR), '~/.local/state/osquery') || '/osqueryd.snapshots.log*',
    format = 'newline_delimited',
    columns = {name: 'VARCHAR', unixTime: 'BIGINT', snapshot: 'JSON[]'}
  ) s, bounds b
  -- Counters are cumulative, so keep 10 minutes before the window for the first delta.
  WHERE s.unixTime >= b.lo - 600 AND s.unixTime <= b.hi
),
host_samples AS (
  SELECT t, 100 * (idle - lag(idle) OVER w) / NULLIF(total - lag(total) OVER w, 0) AS idle_pct
  FROM (
    SELECT DISTINCT t, (j->>'idle')::BIGINT AS idle,
      (j->>'user')::BIGINT + (j->>'nice')::BIGINT + (j->>'system')::BIGINT + (j->>'idle')::BIGINT AS total
    FROM snaps WHERE name = 'host_cpu'
  )
  WINDOW w AS (ORDER BY t)
),
busy AS (
  SELECT h.t // 60 AS m, AVG(h.idle_pct) AS idle_pct
  FROM host_samples h, bounds b
  WHERE h.idle_pct IS NOT NULL AND h.t >= b.lo
  GROUP BY m
  ORDER BY idle_pct
  LIMIT COALESCE(TRY_CAST(getvariable('limit') AS INTEGER), 20)
),
pressure AS (
  SELECT t // 60 AS m, MAX((j->>'pressure_level')::INT) AS pressure_level
  FROM snaps WHERE name = 'pressure' GROUP BY m
),
groups AS (
  SELECT t // 60 AS m, pname, SUM(dcpu) AS cpu_ms
  FROM (
    SELECT t, pname, cpu_ms - lag(cpu_ms) OVER w AS dcpu, t - lag(t) OVER w AS gap
    FROM (
      SELECT DISTINCT t, j->>'name' AS pname, (j->>'cpu_time')::BIGINT AS cpu_ms
      FROM snaps WHERE name = 'proc_groups' AND j->>'name' <> ''
    )
    WINDOW w AS (PARTITION BY pname ORDER BY t)
  )
  -- A member's exit drops the total, and a gap means the group fell under the query's HAVING.
  WHERE dcpu > 0 AND gap <= 15
  GROUP BY m, pname
),
top_groups AS (
  SELECT b.m, string_agg(g.pname || ' ' || ROUND(g.cpu_ms / 60000.0, 1), ', ' ORDER BY g.cpu_ms DESC) AS top_groups
  FROM busy b
  JOIN (SELECT *, row_number() OVER (PARTITION BY m ORDER BY cpu_ms DESC) AS rank FROM groups) g
    ON g.m = b.m AND g.rank <= 5
  GROUP BY b.m
),
procs AS (
  SELECT t, pid, st, cpu_ms - lag(cpu_ms) OVER w AS dcpu
  FROM (
    SELECT DISTINCT t, (j->>'pid')::INT AS pid, (j->>'start_time')::BIGINT AS st,
      (j->>'user_time')::BIGINT + (j->>'system_time')::BIGINT AS cpu_ms
    FROM snaps WHERE name = 'procs'
  )
  WINDOW w AS (PARTITION BY pid, st ORDER BY t)
),
tags AS (
  SELECT DISTINCT
    (columns->>'pid')::INT AS pid,
    (columns->>'start_time')::BIGINT AS st,
    TRY_CAST(columns->>'parent' AS INT) AS parent,
    columns->>'value' AS session_id
  FROM read_json(
    COALESCE(TRY_CAST(getvariable('osquery_dir') AS VARCHAR), '~/.local/state/osquery') || '/osqueryd.results.log*',
    format = 'newline_delimited',
    columns = {name: 'VARCHAR', columns: 'JSON'}
  )
  WHERE name = 'proc_tags' AND columns->>'key' = 'CLAUDE_CODE_SESSION_ID'
),
-- A tagged process's parent is the Claude Code process that spawned it, whose own
-- environment has no session id. A pid only counts while the parent's start precedes
-- the child's, so a reused pid is not credited.
owners AS (
  SELECT pid, st, session_id FROM tags
  UNION
  SELECT DISTINCT p.pid, p.st, t.session_id
  FROM tags t JOIN (SELECT DISTINCT pid, st FROM procs) p ON p.pid = t.parent AND p.st <= t.st
),
agent_cpu AS (
  SELECT p.t // 60 AS m, o.session_id, SUM(p.dcpu) / 1000.0 AS cpu_s
  FROM procs p JOIN owners o ON o.pid = p.pid AND o.st = p.st
  WHERE p.dcpu > 0 AND p.t // 60 IN (SELECT m FROM busy)
  GROUP BY ALL
),
calls AS (
  SELECT
    c.session_id,
    c.tool_name,
    c.command,
    epoch(c.timestamp) AS t0,
    COALESCE(epoch(r.timestamp), epoch(c.timestamp)) AS t1
  FROM tool_calls c
  LEFT JOIN content_items r
    ON r.host = c.host AND r.session_id = c.session_id
    AND r.tool_use_id = c.tool_id AND r.type = 'tool_result'
  WHERE c.host = 'local'
    -- Index timestamps are naive UTC, so compare epochs rather than cast through the session time zone.
    AND epoch(c.timestamp) >= (SELECT MIN(m) FROM busy) * 60 - 3600
    AND epoch(c.timestamp) < (SELECT MAX(m) FROM busy) * 60 + 60
),
activity AS (
  SELECT
    b.m,
    c.session_id,
    COUNT(*) AS calls,
    string_agg(DISTINCT regexp_extract(c.command, '^\s*([^\s;|&]+(\s+[a-z][a-z-]*)?)(\s|;|$)', 1), ', ')
      FILTER (WHERE c.tool_name = 'Bash') AS commands
  FROM busy b
  JOIN calls c ON c.t0 < (b.m + 1) * 60 AND c.t1 >= b.m * 60
  GROUP BY ALL
),
attributed AS (
  SELECT COALESCE(a.m, x.m) AS m, COALESCE(a.session_id, x.session_id) AS session_id,
    a.calls, a.commands, x.cpu_s
  FROM activity a FULL JOIN agent_cpu x ON x.m = a.m AND x.session_id = a.session_id
)
SELECT
  to_timestamp(b.m * 60)       AS minute,
  ROUND(100 - b.idle_pct, 1)   AS busy_pct,
  p.pressure_level,
  g.top_groups,
  a.session_id,
  l.label,
  COALESCE(a.calls, 0)         AS calls,
  a.commands,
  ROUND(a.cpu_s, 1)            AS agent_cpu_s
FROM busy b
LEFT JOIN attributed a ON a.m = b.m
LEFT JOIN pressure p ON p.m = b.m
LEFT JOIN top_groups g ON g.m = b.m
LEFT JOIN session_labels l ON l.host = 'local' AND l.session_id = a.session_id
ORDER BY b.idle_pct, minute, agent_cpu_s DESC NULLS LAST, calls DESC;
