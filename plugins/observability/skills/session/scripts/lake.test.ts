import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";

const PUBLISH = join(import.meta.dirname, "..", "resources", "lake", "publish.sql");

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "lake-names-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const duckdb = (sql: string) =>
  $`duckdb -init /dev/null -no-agent -bail < ${Buffer.from(sql)}`.cwd(dir).nothrow().quiet();

// Runs publish.sql through its rebuild's drops against a plain DuckDB file, since attaching a
// real lake needs the ducklake extension. The lake has no published_sessions, which forces the rebuild.
async function dropAll(table: string) {
  const quoted = `"${table.replaceAll('"', '""')}"`;
  await duckdb(`
    ATTACH 'index.duckdb' AS idx;
    CREATE TABLE idx.index_meta AS SELECT 1 AS version, 'v' AS views_hash, 'i' AS import_hash;
    CREATE TABLE idx.indexed_files (host VARCHAR, path VARCHAR);
    CREATE TABLE idx.raw (host VARCHAR, session_id VARCHAR, source_file VARCHAR);
    ATTACH 'lake.duckdb' AS lake;
    CREATE TABLE lake.published_files (host VARCHAR, path VARCHAR);
    CREATE TABLE lake.zz (x INTEGER);
    CREATE TABLE lake.${quoted} (x INTEGER);
  `);
  const publish = await Bun.file(PUBLISH).text();
  const read = ".read ddl.sql\n";
  const drops = publish
    .slice(0, publish.indexOf(read) + read.length)
    .replace(/^CALL lake\.set_option.*$/m, "");
  const { exitCode, stdout, stderr } = await duckdb(`
    ATTACH 'index.duckdb' AS idx (READ_ONLY);
    ATTACH 'lake.duckdb' AS lake;
${drops}
SELECT 'left: ' || count(*) FROM duckdb_tables() WHERE database_name = 'lake';`);
  return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
}

test("a rebuild drops a table whose name needs quoting", async () => {
  const { exitCode, stdout } = await dropAll('odd "name"; --');
  expect({ exitCode, last: stdout.trim().split("\n").at(-1) }).toEqual({
    exitCode: 0,
    last: "left: 0",
  });
});

test("a table name holding a line break is refused, not run as a dot command", async () => {
  const { exitCode, stdout, stderr } = await dropAll('"zz";\n.print injected\n--');
  expect(stdout).not.toContain("injected");
  expect(exitCode).not.toBe(0);
  expect(stderr).toContain("Control character in catalog name");
});
