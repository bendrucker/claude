-- ---
-- name: classifier-denial-origin
-- summary: >-
--   Auto-mode classifier denials, each with where the prompt before it came from and
--   whether a typed prompt followed.
-- description: >-
--   One row per `automode-blocked` denial. `prompt_origin` is the `origin` of the latest
--   user turn before the denial: `human` for a typed prompt, `plugin:<name>` for a
--   prompt a plugin submitted, such as `plugin:plannotator` for a Plannotator Inbox reply.
--   `next_origin` and `next_gap_s` describe the next user turn after the denial, so a
--   `plugin:plannotator` denial followed by a `human` turn within minutes reads as a
--   chat retype of an approval the Inbox already carried. Turns from before Claude Code
--   recorded `origin` have none, so their denials drop out.
-- params:
--   - name: origin
--     meaning: one `prompt_origin` value, or all when unset
--   - limit
--   - after_date
--   - before_date
--   - project
--   - host
-- ---
WITH prompts AS (
  SELECT
    host,
    session_id,
    timestamp,
    CASE
      WHEN (data->>'$.origin.kind') = 'plugin' THEN 'plugin:' || (data->>'$.origin.name')
      ELSE (data->>'$.origin.kind')
    END AS origin
  FROM raw
  WHERE type = 'user' AND (data->>'$.origin.kind') IS NOT NULL
),
denials AS (
  SELECT te.host, te.session_id, te.timestamp, te.tool_name, te.project_path
  FROM tool_errors te
  JOIN scoped_sessions() s USING (host, session_id)
  WHERE te.denial_kind = 'automode-blocked'
),
with_prev AS (
  SELECT d.*, p.origin AS prompt_origin
  FROM denials d
  ASOF JOIN prompts p
    ON d.host = p.host AND d.session_id = p.session_id AND d.timestamp >= p.timestamp
),
with_next AS (
  SELECT w.*, n.origin AS next_origin, n.timestamp AS next_ts
  FROM with_prev w
  ASOF LEFT JOIN prompts n
    ON w.host = n.host AND w.session_id = n.session_id AND w.timestamp < n.timestamp
)
SELECT
  prompt_origin,
  tool_name,
  next_origin,
  date_diff('second', timestamp, next_ts) AS next_gap_s,
  SPLIT_PART(project_path, '/', -1) AS project,
  session_id,
  strftime(timestamp, '%Y-%m-%d %H:%M') AS time
FROM with_next
WHERE getvariable('origin') IS NULL OR prompt_origin = getvariable('origin')
ORDER BY timestamp DESC
LIMIT getvariable('limit');
