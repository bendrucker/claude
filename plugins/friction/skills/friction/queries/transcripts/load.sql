-- Reads Claude Code transcripts (JSONL) under `transcripts_dir` and keeps the
-- window ending on `day` (default today) and spanning `days` (default 1).
-- One row per content block of each message.
CREATE TABLE items AS
WITH lines AS (
  SELECT sessionId AS session, type, timestamp, toolDenialKind AS denial_kind, message
  FROM read_json(
    getvariable('transcripts_dir') || '/**/*.jsonl',
    format = 'newline_delimited', union_by_name = true, ignore_errors = true,
    maximum_object_size = 67108864,
    columns = {sessionId: 'VARCHAR', type: 'VARCHAR', timestamp: 'TIMESTAMP',
      toolDenialKind: 'VARCHAR', message: 'JSON'})
  WHERE timestamp >= (coalesce(getvariable('day'), current_date)::DATE - (coalesce(getvariable('days'), 1) - 1))::TIMESTAMP
    AND timestamp < (coalesce(getvariable('day'), current_date)::DATE + 1)::TIMESTAMP
    AND json_type(message -> 'content') = 'ARRAY'
)
SELECT session, type, timestamp, strftime(timestamp, '%Y-%m-%d') AS day, denial_kind,
  unnest(from_json(message -> 'content', '["JSON"]')) AS item
FROM lines;

CREATE TABLE tool_uses AS
SELECT session, day, item ->> 'id' AS id, item ->> 'name' AS tool, item -> 'input' AS input
FROM items WHERE item ->> 'type' = 'tool_use';

CREATE TABLE tool_results AS
SELECT session, day, item ->> 'tool_use_id' AS id, denial_kind,
  coalesce(TRY_CAST(item ->> 'is_error' AS BOOLEAN), false) AS is_error,
  CASE json_type(item -> 'content') WHEN 'VARCHAR' THEN item ->> 'content' ELSE (item -> 'content')::VARCHAR END AS content
FROM items WHERE item ->> 'type' = 'tool_result';
