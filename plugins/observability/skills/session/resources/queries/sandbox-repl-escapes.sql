-- ---
-- name: sandbox-repl-escapes
-- dimensions: [permissions-sandbox]
-- summary: >-
--   Weekly auto-mode refusal rate of Code Mode cells that set `dangerouslyDisableSandbox`,
--   beside standalone Bash calls that set it, the `sandbox` plugin's Code Mode notes' signal.
-- description: >-
--   One row per (host, week, surface). `surface` is `repl` for a Code Mode cell whose script
--   passes `dangerouslyDisableSandbox: true` to a `tools.Bash` call, and `bash` for a Bash call
--   carrying the flag. `refused_pct` is the share auto mode refused. It reads the transcript
--   rather than the mod's `cell` events, so weeks before the notes shipped count too. Remove the
--   notes if the `repl` rate has not dropped toward the `bash` rate two weeks after they ship.
-- params:
--   - after_date
--   - before_date
--   - host
-- ---
WITH calls AS (
  SELECT
    c.host,
    date_trunc('week', c.timestamp) AS week,
    CASE WHEN (c.data->>'name') = 'REPL' THEN 'repl' ELSE 'bash' END AS surface,
    c.data->>'id' AS tool_id
  FROM content_items c
  WHERE c.type = 'tool_use'
    AND date_filter(c.timestamp, getvariable('after_date'), getvariable('before_date'))
    AND host_filter(c.host, getvariable('host'))
    AND (
      ((c.data->>'name') = 'REPL'
        AND regexp_matches(c.data->'input'->>'code', 'dangerouslyDisableSandbox\s*:\s*true'))
      OR ((c.data->>'name') = 'Bash'
        AND TRY_CAST(c.data->'input'->>'dangerouslyDisableSandbox' AS BOOLEAN))
    )
)
SELECT
  calls.host,
  calls.week,
  calls.surface,
  COUNT(*) AS escapes,
  COUNT(te.tool_id) AS refused,
  round(100.0 * COUNT(te.tool_id) / COUNT(*), 1) AS refused_pct
FROM calls
LEFT JOIN tool_errors te
  ON te.tool_id = calls.tool_id AND te.denial_kind = 'automode-blocked'
GROUP BY calls.host, calls.week, calls.surface
ORDER BY calls.week DESC, calls.host, calls.surface;
