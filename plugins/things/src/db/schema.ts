/**
 * Things' SQLite layout. Cultured Code documents none of it, so everything
 * here is reverse-engineered.
 */

import { Database } from "bun:sqlite";
import { homedir } from "node:os";
import { join } from "node:path";

export const REQUIRED_SCHEMA = {
  TMTask: [
    "uuid",
    "type",
    "status",
    "trashed",
    "title",
    "notes",
    "start",
    "startDate",
    "startBucket",
    "reminderTime",
    "deadline",
    "stopDate",
    "creationDate",
    "userModificationDate",
    "project",
    "area",
    "heading",
    "index",
    "todayIndex",
    "rt1_recurrenceRule",
    "rt1_repeatingTemplate",
  ],
  TMArea: ["uuid", "title", "index"],
  TMTag: ["uuid", "title", "parent", "index"],
  TMTaskTag: ["tasks", "tags"],
  TMAreaTag: ["areas", "tags"],
  TMChecklistItem: ["uuid", "title", "status", "task", "index"],
} as const satisfies Record<string, readonly string[]>;

export const TaskType = { todo: 0, project: 1, heading: 2 } as const;

/** `TMTask.status` and `TMChecklistItem.status`. 1 is unused. */
export const STATUS_NAMES = { 0: "open", 2: "canceled", 3: "completed" } as const;
export type Status = (typeof STATUS_NAMES)[keyof typeof STATUS_NAMES];

/** `TMTask.start`: which of the three scheduling buckets a task sits in. */
export const Start = { inbox: 0, anytime: 1, someday: 2 } as const;

export class ThingsSchemaError extends Error {
  constructor(detail: string) {
    super(
      `Things' database no longer matches what this server reads (${detail}). ` +
        "A Things update likely changed its schema: update src/db/schema.ts and run src/db/smoke.integration.ts.",
    );
    this.name = "ThingsSchemaError";
  }
}

const TableColumn = (row: unknown): string | null =>
  typeof row === "object" && row !== null && "name" in row && typeof row.name === "string"
    ? row.name
    : null;

/** Throws {@link ThingsSchemaError} naming every required table or column that is missing. */
export function assertSchema(db: Database): void {
  const missing: string[] = [];
  for (const [table, columns] of Object.entries(REQUIRED_SCHEMA)) {
    const present = new Set(
      db
        .query(`pragma table_info(${table})`)
        .all()
        .map(TableColumn)
        .filter((name) => name !== null),
    );
    if (present.size === 0) {
      missing.push(`table ${table}`);
      continue;
    }
    for (const column of columns) {
      if (!present.has(column)) missing.push(`${table}.${column}`);
    }
  }
  if (missing.length > 0) throw new ThingsSchemaError(`missing ${missing.join(", ")}`);
}

const CONTAINERS = join(homedir(), "Library", "Group Containers");
const DATABASE_GLOB = "*culturedcode.ThingsMac*/**/Things Database.thingsdatabase/main.sqlite";

/**
 * The live store. A machine can have the beta installed beside the release, each in its
 * own container, and the one written most recently is the one in use.
 */
export function findDatabase(env: Record<string, string | undefined> = process.env): string {
  const override = env.THINGS_DATABASE;
  if (override !== undefined && override !== "") return override;

  let candidates: string[];
  try {
    candidates = [...new Bun.Glob(DATABASE_GLOB).scanSync({ cwd: CONTAINERS, absolute: true })];
  } catch (error) {
    throw new Error(
      `Cannot read ${CONTAINERS}. The process reading Things needs access to its group container.`,
      { cause: error },
    );
  }
  const newest = candidates
    .map((path) => ({ path, at: Bun.file(path).lastModified }))
    .toSorted((a, b) => b.at - a.at)[0];
  if (newest === undefined) throw new Error(`No Things database under ${CONTAINERS}`);
  return newest.path;
}

/**
 * Opens the store read-only and checks its schema. Never with `immutable=1`,
 * which skips the write-ahead log where Things keeps its recent edits.
 */
export function openDatabase(path: string = findDatabase()): Database {
  const db = new Database(path, { readonly: true });
  try {
    assertSchema(db);
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}

const YEAR_SHIFT = 16;
const MONTH_SHIFT = 12;
const DAY_SHIFT = 7;

/** `startDate` and `deadline` pack a calendar date as `year << 16 | month << 12 | day << 7`. */
export function encodeDate(date: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (match === null) throw new Error(`Not a yyyy-mm-dd date: ${date}`);
  const [, year, month, day] = match.map(Number);
  return ((year ?? 0) << YEAR_SHIFT) | ((month ?? 0) << MONTH_SHIFT) | ((day ?? 0) << DAY_SHIFT);
}

/**
 * Decodes a packed date to `yyyy-mm-dd`. Throws on a value that does not form a
 * calendar date, since that means the encoding moved.
 */
export function decodeDate(packed: number | null): string | null {
  if (packed === null || packed === 0) return null;
  const year = packed >> YEAR_SHIFT;
  const month = (packed >> MONTH_SHIFT) & 0xf;
  const day = (packed >> DAY_SHIFT) & 0x1f;
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso) {
    throw new ThingsSchemaError(`packed date ${packed} decodes to no calendar date`);
  }
  return iso;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** Today in local time, packed, for comparing against `startDate`. */
export function packedToday(now: Date = new Date()): number {
  return encodeDate(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
}

/** `reminderTime` packs a time of day as `hour << 26 | minute << 20`. */
export function decodeTime(packed: number | null): string | null {
  if (packed === null || packed === 0) return null;
  const hour = packed >> 26;
  const minute = (packed >> 20) & 0x3f;
  if (hour > 23 || minute > 59) {
    throw new ThingsSchemaError(`reminder time ${packed} decodes to no time of day`);
  }
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** Timestamps (`creationDate`, `userModificationDate`, `stopDate`) are Unix seconds. */
export function decodeTimestamp(seconds: number | null): string | null {
  return seconds === null ? null : new Date(seconds * 1000).toISOString();
}
