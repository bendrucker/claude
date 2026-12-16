-- Imports one file: getvariable('source_path') for getvariable('host'). Runs once per
-- changed file, inside the transaction that records the file in indexed_files.
-- Deleting and re-inserting exactly the file's rows (instead of rewriting the whole
-- table) keeps freed blocks reusable after the CHECKPOINT that ends the import run,
-- so the database file stays proportional to the corpus.
-- The file's sessions before and after the re-read, whose content_items rows
-- ensureIndex rebuilds once the import loop ends.
INSERT INTO content_item_scope
SELECT DISTINCT host, session_id FROM raw
WHERE host = getvariable('host')
  AND source_file = getvariable('source_path')
  AND type IN ('user', 'assistant');

DELETE FROM raw
WHERE host = getvariable('host')
  AND source_file = getvariable('source_path');

-- ROW_NUMBER() OVER () with no ORDER BY relies on the scan preserving file order.
-- A single-file scan holds that in practice, but it is formally undefined; and
-- ignore_errors skips unparseable lines, so source_line can trail the physical
-- line number in files with malformed lines.
--
-- The projected columns come from pinned_columns (00_pinned.sql), which db.ts also
-- applies to rows already in the table, so an edit there reaches the whole corpus
-- without re-reading a file.
--
-- ignore_errors does not cover a line longer than the reader's buffer: that fails the
-- whole file, and the refresh with it. At the 16 MiB maximum_object_size default the
-- buffer holds 32 MiB, which a transcript line carrying a large tool result or image
-- can pass. The buffer grows to twice the limit only when a line needs it, so 256 MiB
-- costs nothing on ordinary files, and its 512 MiB buffer fits under WRITER_CONFIG's
-- 4 GiB memory_limit, where 1 GiB's 2 GiB buffer runs out of memory.
INSERT INTO raw
SELECT
  getvariable('host')                                 AS host,
  UNNEST(pinned_columns(json)),
  filename                                            AS source_file,
  ROW_NUMBER() OVER ()                                AS source_line,
  json                                                AS data
FROM read_json_objects(
  getvariable('source_path'),
  format='newline_delimited',
  ignore_errors=true,
  maximum_object_size=268435456,
  filename=true
);

INSERT INTO content_item_scope
SELECT DISTINCT host, session_id FROM raw
WHERE host = getvariable('host')
  AND source_file = getvariable('source_path')
  AND type IN ('user', 'assistant');

INSERT INTO field_scope VALUES (getvariable('host'), getvariable('source_path'));
