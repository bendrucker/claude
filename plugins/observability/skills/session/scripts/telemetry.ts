import { readdirSync } from "node:fs";
import { mkdir, readdir, rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { Database, ScannedFile } from "./db";
import { LOCAL_HOST, dirExists, indexedFiles, reap, syncSource } from "./file-catalog";
import type { Source } from "./file-catalog";
import { MiB, overCap } from "./retention";

interface Entry {
  name: string;
  isFile(): boolean;
  isDirectory(): boolean;
}

export interface DebugEvent {
  line: number;
  ts: string;
  event: string;
  fields: Record<string, string>;
}

const STALL = /^(\S+) \[\w+\] \[Stall\] (\w+)(.*)$/;
const IGNORED_RULE =
  /^(\S+) \[\w+\] Ignoring dangerous permission (.+) from (.+) \(bypasses classifier\)$/;

function parseFields(text: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const token of text.trim().split(/\s+/)) {
    const eq = token.indexOf("=");
    if (eq > 0) {
      fields[token.slice(0, eq)] = token.slice(eq + 1);
    }
  }
  return fields;
}

/**
 * The `[Stall]` timing lines and the allow rules auto mode dropped, out of one
 * `~/.claude/debug/<session>.txt`.
 */
export function parseDebugLog(text: string): DebugEvent[] {
  const events: DebugEvent[] = [];
  for (const [index, line] of text.split("\n").entries()) {
    const stall = STALL.exec(line);
    if (stall?.[1] !== undefined && stall[2] !== undefined) {
      events.push({
        line: index + 1,
        ts: stall[1],
        event: stall[2],
        fields: parseFields(stall[3] ?? ""),
      });
      continue;
    }
    const ignored = IGNORED_RULE.exec(line);
    if (ignored?.[1] !== undefined && ignored[2] !== undefined && ignored[3] !== undefined) {
      events.push({
        line: index + 1,
        ts: ignored[1],
        event: "dangerous_rule_ignored",
        fields: { rule: ignored[2], source: ignored[3] },
      });
    }
  }
  return events;
}

const keepRows = () => Promise.resolve();

// Unprefixed local keys match the rows an older index wrote, so an upgrade doesn't
// re-read those files.
const catalogKey = (source: string, host: string): string =>
  host === LOCAL_HOST ? source : `${host}/${source}`;

const fileOf = (path: string): ScannedFile => {
  const file = Bun.file(path);
  return { path, mtime: Math.trunc(file.lastModified), size: file.size };
};

function scanDebugLogs(root: string): ScannedFile[] {
  return (listRoot(root) ?? [])
    .filter((entry) => entry.isFile() && entry.name.endsWith(".txt"))
    .map((entry) => fileOf(join(root, entry.name)));
}

function scanModEvents(root: string): ScannedFile[] {
  return (listRoot(root) ?? [])
    .filter((entry) => entry.isDirectory())
    .flatMap((dir) =>
      (listRoot(join(root, dir.name)) ?? [])
        .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
        .map((entry) => fileOf(join(root, dir.name, entry.name))),
    );
}

const debugLogs = (root: string, host: string): Source => ({
  catalog: "telemetry_files",
  key: catalogKey("debug", host),
  root,
  cap: 2048 * MiB,
  scan: scanDebugLogs,
  async import(db, file) {
    const events = parseDebugLog(await Bun.file(file.path).text());
    await db.run("DELETE FROM debug_events WHERE source_file = $path", { path: file.path });
    if (events.length === 0) {
      return;
    }
    await db.run(
      `INSERT INTO debug_events
       SELECT $host, $session, $path,
              (e->>'line')::BIGINT, TRY_CAST(e->>'ts' AS TIMESTAMP), e->>'event', e->'fields'
       FROM (SELECT unnest(from_json($events, '["JSON"]')) AS e)`,
      {
        host,
        session: basename(file.path, ".txt"),
        path: file.path,
        events: JSON.stringify(events),
      },
    );
  },
  remove: keepRows,
});

const modEvents = (root: string, host: string): Source => ({
  catalog: "telemetry_files",
  key: catalogKey("mod-events", host),
  root,
  cap: 500 * MiB,
  scan: scanModEvents,
  async import(db, file) {
    await db.run("DELETE FROM mod_events WHERE source_file = $path", { path: file.path });
    await db.run(
      `INSERT INTO mod_events
       SELECT
         $host,
         attributes->>'$."session.id"',
         scope->>'$.name',
         event_name,
         try_strptime(timestamp, '%Y-%m-%dT%H:%M:%S.%gZ') AS ts,
         severity_text,
         severity_number < 13,
         TRY_CAST(attributes->>'$.duration_ms' AS BIGINT),
         resource->>'$."claude_code.surface"',
         attributes,
         $path
       FROM read_json(
         $path,
         columns = {
           timestamp: 'VARCHAR', severity_text: 'VARCHAR', severity_number: 'INTEGER',
           event_name: 'VARCHAR', attributes: 'JSON', resource: 'JSON', scope: 'JSON'
         },
         format = 'newline_delimited',
         ignore_errors = true
       )
       WHERE event_name IS NOT NULL AND ts IS NOT NULL`,
      { host, path: file.path },
    );
  },
  remove: keepRows,
});

function scanProfiles(root: string): ScannedFile[] {
  return (listRoot(root) ?? [])
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => fileOf(join(root, entry.name)));
}

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    return false;
  }
}

// A reader writes its profile as its query finishes, so a refresh can catch one half
// written. It records with no rows, and the rewrite's new size reimports it.
const queryProfiles = (root: string, host: string): Source => ({
  catalog: "telemetry_files",
  key: "profiles",
  root,
  cap: 100 * MiB,
  scan: scanProfiles,
  async import(db, file) {
    await db.run("DELETE FROM query_profiles WHERE source_file = $path", { path: file.path });
    const profile = await Bun.file(file.path).text();
    if (!isJson(profile)) {
      return;
    }
    await db.run(
      `INSERT INTO query_profiles
       SELECT
         $host,
         nullif($session, 'cli'),
         epoch_ms($mtime::BIGINT),
         p->>'$.query.sql',
         TRY_CAST(p->>'$.query.total_time' AS DOUBLE),
         TRY_CAST(p->>'$.query.cpu_time' AS DOUBLE),
         TRY_CAST(p->>'$.io.total_bytes_read' AS BIGINT),
         TRY_CAST(p->>'$.io.total_bytes_written' AS BIGINT),
         TRY_CAST(p->>'$.query.total_rows_scanned' AS BIGINT),
         TRY_CAST(p->>'$.system.peak_buffer_memory' AS BIGINT),
         TRY_CAST(p->>'$.system.peak_temp_dir_size' AS BIGINT),
         $path
       FROM (SELECT $profile::JSON AS p)
       WHERE p->>'$.query.sql' IS NOT NULL`,
      {
        host,
        session: basename(file.path).split(".")[0] ?? "cli",
        mtime: String(file.mtime),
        path: file.path,
        profile,
      },
    );
  },
  remove: keepRows,
});

// A missing directory lists as empty. diffSource checks the root first, so this covers a
// session directory removed mid-scan.
function listRoot(root: string): Entry[] | undefined {
  try {
    return readdirSync(root, { withFileTypes: true });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

/**
 * Deletes the oldest files past the source's cap, among those indexed as they stand, and
 * drops their catalog rows. The source's `remove` decides whether their rows stay.
 */
export async function prune(db: Database, source: Source): Promise<number> {
  if (source.cap === undefined || !dirExists(source.root)) {
    return 0;
  }
  const scanned = await source.scan(source.root);
  const indexed = await indexedFiles(db, source);
  const current = new Set(indexed.map((row) => `${row.path}\0${row.mtime}\0${row.size}`));
  const doomed = overCap(scanned, source.cap, (file) =>
    current.has(`${file.path}\0${file.mtime}\0${file.size}`),
  );
  let pruned = 0;
  for (const file of doomed) {
    try {
      // oxlint-disable-next-line no-await-in-loop -- one DuckDB connection serves the refresh, and each reap commits as its own transaction.
      await rm(file.path, { force: true });
      // oxlint-disable-next-line no-await-in-loop -- see above.
      await reap(db, source, file.path);
      pruned += 1;
    } catch {
      // A file that cannot be deleted stays indexed and is retried on the next refresh.
    }
  }
  const dirs = new Set(doomed.map((file) => dirname(file.path)).filter((d) => d !== source.root));
  await Promise.all([...dirs].map(removeIfEmpty));
  return pruned;
}

async function removeIfEmpty(dir: string): Promise<void> {
  const entries = await readdir(dir).catch(() => undefined);
  if (entries?.length === 0) {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * Indexes a host's debug logs and mod events, which live beside its projects
 * directory, then prunes past each source's cap. Returns how many files changed.
 */
export async function ensureTelemetry(
  db: Database,
  projectsDir: string,
  host: string,
): Promise<number> {
  const configDir = dirname(projectsDir);
  let changed = 0;
  for (const source of [
    debugLogs(join(configDir, "debug"), host),
    modEvents(join(configDir, "mod-events"), host),
  ]) {
    // oxlint-disable-next-line no-await-in-loop -- one DuckDB connection serves the refresh.
    changed += await syncSource(db, source);
    // oxlint-disable-next-line no-await-in-loop -- pruning reads the catalog the sync just wrote.
    changed += await prune(db, source);
  }
  return changed;
}

/** Marks the directory limits.sql writes profiles to, which a reader requires before writing there. */
export const PROFILES_MARKER = ".enabled";

/**
 * Creates the profiles directory and its marker, indexes the profiles readers wrote,
 * then prunes past the cap. Returns how many files changed.
 */
export async function ensureProfiles(db: Database, root: string): Promise<number> {
  await mkdir(root, { recursive: true });
  const marker = Bun.file(join(root, PROFILES_MARKER));
  if (!(await marker.exists())) {
    await Bun.write(marker, "");
  }
  const source = queryProfiles(root, "local");
  return (await syncSource(db, source)) + (await prune(db, source));
}
