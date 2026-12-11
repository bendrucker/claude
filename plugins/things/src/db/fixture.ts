/**
 * An in-memory database shaped like Things' store, with only the columns
 * {@link REQUIRED_SCHEMA} names.
 */

import { Database } from "bun:sqlite";
import { encodeDate, REQUIRED_SCHEMA } from "./schema";

const COLUMN_TYPES: Record<string, string> = {
  type: "INTEGER",
  status: "INTEGER",
  trashed: "INTEGER",
  start: "INTEGER",
  startDate: "INTEGER",
  startBucket: "INTEGER",
  reminderTime: "INTEGER",
  deadline: "INTEGER",
  stopDate: "REAL",
  creationDate: "REAL",
  userModificationDate: "REAL",
  index: "INTEGER",
  todayIndex: "INTEGER",
  rt1_recurrenceRule: "BLOB",
};

export function createFixtureDatabase(
  schema: Record<string, readonly string[]> = REQUIRED_SCHEMA,
): Database {
  const db = new Database(":memory:");
  for (const [table, columns] of Object.entries(schema)) {
    const definitions = columns.map((column) => `"${column}" ${COLUMN_TYPES[column] ?? "TEXT"}`);
    db.run(`create table ${table} (${definitions.join(", ")})`);
  }
  return db;
}

function insert(db: Database, table: string, row: Record<string, string | number | null>): void {
  const columns = Object.keys(row);
  db.query(
    `insert into ${table} (${columns.map((column) => `"${column}"`).join(", ")}) values (${columns.map((column) => `$${column}`).join(", ")})`,
  ).run(Object.fromEntries(Object.entries(row).map(([key, value]) => [`$${key}`, value])));
}

export interface TaskFields {
  uuid: string;
  type: number;
  status: number;
  trashed: number;
  title: string;
  notes: string | null;
  start: number;
  startDate: string | null;
  startBucket: number;
  reminderTime: number | null;
  deadline: string | null;
  stopDate: number | null;
  creationDate: number;
  userModificationDate: number;
  project: string | null;
  area: string | null;
  heading: string | null;
  index: number;
  todayIndex: number;
  rt1_recurrenceRule: string | null;
  rt1_repeatingTemplate: string | null;
}

/** Inserts a task. Dates are given as `yyyy-mm-dd` and packed on the way in. */
export function makeTask(db: Database, overrides: Partial<TaskFields> & { uuid: string }): void {
  const task: TaskFields = {
    type: 0,
    status: 0,
    trashed: 0,
    title: overrides.uuid,
    notes: null,
    start: 1,
    startDate: null,
    startBucket: 0,
    reminderTime: null,
    deadline: null,
    stopDate: null,
    creationDate: 1_780_000_000,
    userModificationDate: 1_780_000_000,
    project: null,
    area: null,
    heading: null,
    index: 0,
    todayIndex: 0,
    rt1_recurrenceRule: null,
    rt1_repeatingTemplate: null,
    ...overrides,
  };
  insert(db, "TMTask", {
    ...task,
    startDate: task.startDate === null ? null : encodeDate(task.startDate),
    deadline: task.deadline === null ? null : encodeDate(task.deadline),
  });
}

export function makeArea(db: Database, uuid: string, title: string, index = 0): void {
  insert(db, "TMArea", { uuid, title, index });
}

export function makeTag(
  db: Database,
  uuid: string,
  title: string,
  parent: string | null = null,
): void {
  insert(db, "TMTag", { uuid, title, parent, index: 0 });
}

export function tagTask(db: Database, task: string, tag: string): void {
  insert(db, "TMTaskTag", { tasks: task, tags: tag });
}

export function makeChecklistItem(
  db: Database,
  task: string,
  uuid: string,
  title: string,
  status = 0,
  index = 0,
): void {
  insert(db, "TMChecklistItem", { uuid, title, status, task, index });
}

/** Packs a time of day the way `reminderTime` stores it. */
export function packTime(hour: number, minute: number): number {
  return (hour << 26) | (minute << 20);
}
