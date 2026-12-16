-- ---
-- name: query-profiles
-- summary: >-
--   What reads of the index cost the engine: per query shape, its runs, engine time, bytes
--   read, rows scanned, and peak buffer memory, from the profile every `-init limits.sql`
--   reader writes.
-- description: >-
--   One row per query shape, read from `query_profiles`: the SQL with its string and number
--   literals replaced by `?` and its whitespace collapsed, so runs of one named query with
--   different params group together. A profile covers a process's last statement, so a
--   multi-statement read counts only its final query, and the CLI drops leading comments,
--   so a named query shows as its SQL, not its name. `engine_s` and `p50_ms`/`p90_ms` are
--   the profile's `query.total_time`, the engine's time without process startup or output
--   rendering. `read_mb` sums `io.total_bytes_read`, `p50_rows_scanned` is the median of
--   `query.total_rows_scanned`, and `max_buffer_mb` and `max_spill_mb` are the largest
--   `system.peak_buffer_memory` and `system.peak_temp_dir_size` across runs. A shape that
--   reaches `memory_limit` in `max_buffer_mb` is the one that spills or runs out of memory.
--   Ordered by total engine time. Rows stay after retention prunes their files past 100 MB,
--   and every row is `local`. A statement DuckDB answers without a physical plan, such as a
--   bare `count(*)` over a table, writes no profile.
-- params:
--   - name: limit
--     default: 25
--     meaning: query shapes to return
--   - after_date
--   - before_date
--   - host
-- ---
WITH shaped AS (
  SELECT
    *,
    regexp_replace(
      regexp_replace(regexp_replace(trim(sql), '''[^'']*''', '?', 'g'), '\b[0-9]+(\.[0-9]+)?\b', '?', 'g'),
      '\s+', ' ', 'g'
    ) AS shape
  FROM query_profiles
  WHERE date_filter(ts, getvariable('after_date'), getvariable('before_date'))
    AND host_filter(host, getvariable('host'))
)
SELECT
  left(shape, 200) AS query,
  COUNT(*) AS runs,
  COUNT(DISTINCT session_id) AS sessions,
  round(SUM(total_time), 2) AS engine_s,
  round(1000 * quantile_cont(total_time, 0.5), 1) AS p50_ms,
  round(1000 * quantile_cont(total_time, 0.9), 1) AS p90_ms,
  round(SUM(bytes_read) / 1e6, 1) AS read_mb,
  quantile_cont(rows_scanned, 0.5)::BIGINT AS p50_rows_scanned,
  round(MAX(peak_buffer_memory) / 1e6, 1) AS max_buffer_mb,
  round(MAX(peak_temp_dir_size) / 1e6, 1) AS max_spill_mb,
  MAX(ts) AS last_seen
FROM shaped
GROUP BY shape
ORDER BY engine_s DESC
LIMIT COALESCE(TRY_CAST(getvariable('limit') AS INTEGER), 25);
