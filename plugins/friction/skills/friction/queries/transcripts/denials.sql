-- Calls a permission mechanism refused, by mechanism, auto-mode reason tag, tool, and
-- command head. Hook denies are left out: they are style and safety gates owned by
-- their own plugins. The head skips a leading `cd <dir>` and variable assignments.
WITH refused AS (
  SELECT r.day, r.session, r.denial_kind AS kind, r.content, u.tool,
    regexp_replace(trim(u.input ->> 'command'), '^((cd\s+\S+\s*(&&|;)\s*)|([A-Za-z_][A-Za-z0-9_]*=\S*\s+))+', '') AS command
  FROM tool_results r LEFT JOIN tool_uses u USING (session, id)
  WHERE r.denial_kind IS NOT NULL AND r.denial_kind NOT IN ('interrupted', 'cancelled')
    AND NOT regexp_matches(r.content, 'PreToolUse:\S+ hook')
)
SELECT day, kind, nullif(regexp_extract(content, 'Reason: \[([^\]]+)\]', 1), '') AS tag, tool,
  nullif(array_to_string(string_split(command, ' ')[1:2], ' '), '') AS head,
  count(*) AS calls, count(DISTINCT session) AS sessions
FROM refused GROUP BY ALL ORDER BY day, calls DESC;
