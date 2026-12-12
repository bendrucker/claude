/**
 * Reads served straight from Things' SQLite store, which work with Things
 * closed.
 */

import type { Database } from "bun:sqlite";
import { z } from "zod";
import {
  decodeDate,
  decodeTime,
  decodeTimestamp,
  packedToday,
  STATUS_NAMES,
  Start,
  type Status,
  TaskType,
  ThingsSchemaError,
} from "./schema";

/** How much of each todo's notes a list read returns. Notes dominate a list's size. */
export const NOTES_PREVIEW_CHARS = 120;

export const LISTS = ["inbox", "today", "anytime", "upcoming", "someday"] as const;
export type List = (typeof LISTS)[number];
type Placement = List | "logbook" | "trash";

const SEPARATOR = "\u001f";

/**
 * A todo under a heading has no `project` of its own. Its project is the
 * heading's. A todo scheduled for a date keeps start=2 after the date arrives,
 * which leaves the date alone to decide Today.
 */
const TODO_SELECT = `
  select
    t.uuid as id, t.title, t.notes, t.status, t.trashed, t.start, t.startDate, t.startBucket,
    t.reminderTime, t.deadline, t.stopDate, t.creationDate, t.userModificationDate,
    p.uuid as projectId, p.title as project,
    a.uuid as areaId, a.title as area,
    h.uuid as headingId, h.title as heading,
    t.rt1_repeatingTemplate is not null as repeating, t."index" as position, t.todayIndex,
    (select group_concat(tag.title, '${SEPARATOR}') from TMTaskTag tt
      join TMTag tag on tag.uuid = tt.tags where tt.tasks = t.uuid) as tags,
    (select count(*) from TMChecklistItem c where c.task = t.uuid) as checklistTotal,
    (select count(*) from TMChecklistItem c where c.task = t.uuid and c.status = 0) as checklistOpen,
    case
      when t.trashed = 1 or p.trashed = 1 or h.trashed = 1 then 'trash'
      when t.status != 0 then 'logbook'
      when t.start = ${Start.inbox} then 'inbox'
      when t.startDate is not null and t.startDate <= $today then 'today'
      when t.start = ${Start.anytime} and coalesce(p.start, ${Start.anytime}) = ${Start.anytime} then 'anytime'
      when t.startDate is not null then 'upcoming'
      else 'someday'
    end as list
  from TMTask t
  left join TMTask h on h.uuid = t.heading
  left join TMTask p on p.uuid = coalesce(t.project, h.project)
  left join TMArea a on a.uuid = coalesce(t.area, p.area)
  where t.type = ${TaskType.todo} and t.rt1_recurrenceRule is null`;

const statusCode = z.union([z.literal(0), z.literal(2), z.literal(3)]);
const startCode = z.union([z.literal(0), z.literal(1), z.literal(2)]);

const TodoRow = z.object({
  id: z.string(),
  title: z.string().nullable(),
  notes: z.string().nullable(),
  status: statusCode,
  trashed: z.number(),
  start: startCode,
  startDate: z.number().nullable(),
  startBucket: z.number().nullable(),
  reminderTime: z.number().nullable(),
  deadline: z.number().nullable(),
  stopDate: z.number().nullable(),
  creationDate: z.number().nullable(),
  userModificationDate: z.number().nullable(),
  projectId: z.string().nullable(),
  project: z.string().nullable(),
  areaId: z.string().nullable(),
  area: z.string().nullable(),
  headingId: z.string().nullable(),
  heading: z.string().nullable(),
  repeating: z.number(),
  tags: z.string().nullable(),
  checklistTotal: z.number(),
  checklistOpen: z.number(),
  list: z.enum([...LISTS, "logbook", "trash"]),
});
type TodoRow = z.infer<typeof TodoRow>;

function parseRows<T>(schema: z.ZodType<T>, rows: unknown[], source: string): T[] {
  return rows.map((row) => {
    const parsed = schema.safeParse(row);
    if (!parsed.success) {
      throw new ThingsSchemaError(`${source} row did not parse: ${z.prettifyError(parsed.error)}`);
    }
    return parsed.data;
  });
}

/** Drops absent, false, and empty fields. */
type Compacted<T> = { [K in keyof T]?: Exclude<T[K], null | false> };

function isMeaningful<V>(field: V): field is Exclude<V, null | false> {
  return (
    field !== null &&
    field !== undefined &&
    field !== false &&
    field !== "" &&
    !(Array.isArray(field) && field.length === 0)
  );
}

function compact<T extends Record<string, unknown>>(value: T): Compacted<T> {
  const result: Compacted<T> = {};
  for (const key in value) {
    const field = value[key];
    if (isMeaningful(field)) result[key] = field;
  }
  return result;
}

function splitTags(tags: string | null): string[] {
  return tags === null || tags === "" ? [] : tags.split(SEPARATOR).toSorted();
}

export interface Todo {
  id: string;
  title: string;
  status: Status;
  list: Placement;
  when?: string;
  evening?: boolean;
  reminder?: string;
  deadline?: string;
  tags?: string[];
  project?: string;
  projectId?: string;
  area?: string;
  areaId?: string;
  heading?: string;
  headingId?: string;
  repeating?: boolean;
  checklist?: string;
  notesPreview?: string;
  hasMoreNotes?: boolean;
  created?: string;
  modified?: string;
  stopped?: string;
}

function toTodo(row: TodoRow): Todo {
  const notes = row.notes ?? "";
  return {
    id: row.id,
    title: row.title ?? "",
    status: STATUS_NAMES[row.status],
    list: row.list,
    ...compact({
      when: decodeDate(row.startDate),
      evening: row.startBucket === 1,
      reminder: decodeTime(row.reminderTime),
      deadline: decodeDate(row.deadline),
      tags: splitTags(row.tags),
      project: row.project,
      projectId: row.projectId,
      area: row.area,
      areaId: row.areaId,
      heading: row.heading,
      headingId: row.headingId,
      repeating: row.repeating === 1,
      checklist:
        row.checklistTotal > 0
          ? `${row.checklistTotal - row.checklistOpen}/${row.checklistTotal} done`
          : null,
      notesPreview: notes.slice(0, NOTES_PREVIEW_CHARS),
      hasMoreNotes: notes.length > NOTES_PREVIEW_CHARS,
      created: decodeTimestamp(row.creationDate),
      modified: decodeTimestamp(row.userModificationDate),
      stopped: decodeTimestamp(row.stopDate),
    }),
  };
}

export interface ItemPage<T> {
  count: number;
  truncatedByLimit: boolean;
  items: T[];
}

function page<T>(items: T[], limit: number | undefined): ItemPage<T> {
  const truncated = limit !== undefined && items.length > limit;
  const kept = truncated ? items.slice(0, limit) : items;
  return { count: kept.length, truncatedByLimit: truncated, items: kept };
}

/** Fetches one past the limit so the page can say whether it stopped early. */
function limitClause(limit: number | undefined): string {
  return limit === undefined ? "" : ` limit ${Math.floor(limit) + 1}`;
}

function todoRows(
  db: Database,
  where: string,
  order: string,
  params: Record<string, string | number>,
  limit?: number,
): TodoRow[] {
  const sql = `select * from (${TODO_SELECT}) where ${where} order by ${order}${limitClause(limit)}`;
  return parseRows(TodoRow, db.query(sql).all({ $today: packedToday(), ...params }), "TMTask");
}

const LIST_ORDER: Record<List, string> = {
  inbox: "position",
  today: "todayIndex, position",
  anytime: "position",
  upcoming: "startDate, todayIndex, position",
  someday: "position",
};

export function listTodos(db: Database, list: List, limit?: number): ItemPage<Todo> {
  const rows = todoRows(db, "list = $list", LIST_ORDER[list], { $list: list }, limit);
  return page(rows.map(toTodo), limit);
}

const ChecklistRow = z.object({ id: z.string(), title: z.string().nullable(), status: statusCode });

export interface TodoDetail extends Todo {
  notes?: string;
  checklistItems?: { id: string; title: string; status: Status }[];
  trashed?: boolean;
}

export function getTodos(db: Database, ids: string[]): TodoDetail[] {
  if (ids.length === 0) return [];
  const params = Object.fromEntries(ids.map((id, index) => [`$id${index}`, id]));
  const rows = todoRows(db, `id in (${Object.keys(params).join(", ")})`, "id", params);
  const byId = new Map(rows.map((row) => [row.id, row]));

  return ids.flatMap((id) => {
    const row = byId.get(id);
    if (row === undefined) return [];
    const items = parseRows(
      ChecklistRow,
      db
        .query(
          `select uuid as id, title, status from TMChecklistItem where task = $id order by "index"`,
        )
        .all({ $id: id }),
      "TMChecklistItem",
    );
    const { notesPreview: _preview, hasMoreNotes: _more, ...todo } = toTodo(row);
    return [
      {
        ...todo,
        ...compact({
          notes: row.notes,
          trashed: row.list === "trash",
          checklistItems: items.map((item) => ({
            id: item.id,
            title: item.title ?? "",
            status: STATUS_NAMES[item.status],
          })),
        }),
      },
    ];
  });
}

export function getTodo(db: Database, id: string): TodoDetail {
  const [todo] = getTodos(db, [id]);
  if (todo === undefined) throw new Error(`Todo not found: ${id}`);
  return todo;
}

const OPEN_PLACEMENT = `list in ('inbox', 'today', 'anytime', 'upcoming', 'someday')`;

function placementFilter(includeLogbook: boolean): string {
  return includeLogbook ? `list != 'trash'` : OPEN_PLACEMENT;
}

const IdRow = z.object({ id: z.string() });

function idsWhere(db: Database, sql: string, params: Record<string, string | number>): string[] {
  return parseRows(IdRow, db.query(sql).all(params), "lookup").map((row) => row.id);
}

export type FindBy = "tag" | "project" | "area";

/**
 * Open todos tagged with a tag, filed in a project (under any of its headings),
 * or filed directly in an area. Names match case-insensitively.
 */
export function findTodos(
  db: Database,
  by: FindBy,
  value: string,
  options: { includeLogbook?: boolean; limit?: number } = {},
): ItemPage<Todo> {
  const placement = placementFilter(options.includeLogbook ?? false);
  let ids: string[];
  let where: string;

  switch (by) {
    case "tag":
      ids = idsWhere(db, "select uuid as id from TMTag where title = $value collate nocase", {
        $value: value,
      });
      where = `id in (select tasks from TMTaskTag where tags in (${quoteList(ids)}))`;
      break;
    case "project":
      ids = idsWhere(
        db,
        `select uuid as id from TMTask where type = ${TaskType.project} and trashed = 0 and title = $value collate nocase`,
        { $value: value },
      );
      where = `projectId in (${quoteList(ids)})`;
      break;
    case "area":
      ids = idsWhere(db, "select uuid as id from TMArea where title = $value collate nocase", {
        $value: value,
      });
      where = `areaId in (${quoteList(ids)}) and projectId is null`;
      break;
  }

  if (ids.length === 0) {
    throw new Error(`${by[0]?.toUpperCase()}${by.slice(1)} not found: ${value}`);
  }
  const rows = todoRows(db, `${where} and ${placement}`, '"list", id', {}, options.limit);
  return page(rows.map(toTodo), options.limit);
}

/** Quotes ids read from the database for an `in (...)` list. */
function quoteList(ids: string[]): string {
  return ids.map((id) => `'${id.replaceAll("'", "''")}'`).join(", ");
}

function likePattern(text: string): string {
  return `%${text.replaceAll(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

export type SearchField = "title" | "notes" | "both";

/** Case-insensitive substring search over titles, notes, or both. */
export function searchTodos(
  db: Database,
  text: string,
  options: { field?: SearchField; includeLogbook?: boolean; limit?: number } = {},
): ItemPage<Todo> {
  const field = options.field ?? "both";
  const matches = [
    ...(field === "notes" ? [] : [`title like $pattern escape '\\'`]),
    ...(field === "title" ? [] : [`notes like $pattern escape '\\'`]),
  ];
  const rows = todoRows(
    db,
    `(${matches.join(" or ")}) and ${placementFilter(options.includeLogbook ?? false)}`,
    "userModificationDate desc",
    { $pattern: likePattern(text) },
    options.limit,
  );
  return page(rows.map(toTodo), options.limit);
}

/**
 * Seconds since the epoch for a range bound. A bare date covers the whole local
 * day: `end: 2026-07-31` includes todos completed that evening.
 */
export function rangeBound(value: string, edge: "start" | "end"): number {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const parsed = dateOnly
    ? new Date(`${value}T${edge === "start" ? "00:00:00" : "23:59:59.999"}`)
    : new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new Error(`Not an ISO 8601 date: ${value}`);
  return parsed.getTime() / 1000;
}

export interface LogbookEntry extends Todo {
  notes?: string;
}

/** Completed and canceled todos stopped within the range, newest first. */
export function queryLogbook(
  db: Database,
  start: string,
  end: string,
  options: { notesContains?: string; limit?: number } = {},
): ItemPage<LogbookEntry> {
  const notesFilter = options.notesContains === undefined ? "" : " and instr(notes, $notes) > 0";
  const rows = todoRows(
    db,
    `list = 'logbook' and stopDate between $start and $end${notesFilter}`,
    "stopDate desc",
    {
      $start: rangeBound(start, "start"),
      $end: rangeBound(end, "end"),
      $notes: options.notesContains ?? "",
    },
    options.limit,
  );
  return page(
    rows.map((row) => {
      const entry: LogbookEntry = toTodo(row);
      if (options.notesContains !== undefined) entry.notes = row.notes ?? "";
      return entry;
    }),
    options.limit,
  );
}

const ProjectRow = z.object({
  id: z.string(),
  title: z.string().nullable(),
  notes: z.string().nullable(),
  status: statusCode,
  trashed: z.number(),
  start: startCode,
  startDate: z.number().nullable(),
  deadline: z.number().nullable(),
  areaId: z.string().nullable(),
  area: z.string().nullable(),
  tags: z.string().nullable(),
  openTodos: z.number(),
  creationDate: z.number().nullable(),
  userModificationDate: z.number().nullable(),
  stopDate: z.number().nullable(),
});

const PROJECT_SELECT = `
  select
    p.uuid as id, p.title, p.notes, p.status, p.trashed, p.start, p.startDate, p.deadline,
    a.uuid as areaId, a.title as area,
    (select group_concat(tag.title, '${SEPARATOR}') from TMTaskTag tt
      join TMTag tag on tag.uuid = tt.tags where tt.tasks = p.uuid) as tags,
    (select count(*) from TMTask t left join TMTask h on h.uuid = t.heading
      where coalesce(t.project, h.project) = p.uuid and t.type = ${TaskType.todo}
        and t.status = 0 and t.trashed = 0 and t.rt1_recurrenceRule is null) as openTodos,
    p.creationDate, p.userModificationDate, p.stopDate
  from TMTask p
  left join TMArea a on a.uuid = p.area
  where p.type = ${TaskType.project}`;

export interface Project {
  id: string;
  title: string;
  status: Status;
  trashed?: boolean;
  someday?: boolean;
  when?: string;
  deadline?: string;
  area?: string;
  areaId?: string;
  tags?: string[];
  openTodos: number;
  notesPreview?: string;
  hasMoreNotes?: boolean;
  created?: string;
  modified?: string;
  stopped?: string;
}

function toProject(row: z.infer<typeof ProjectRow>): Project {
  const notes = row.notes ?? "";
  return {
    id: row.id,
    title: row.title ?? "",
    status: STATUS_NAMES[row.status],
    openTodos: row.openTodos,
    ...compact({
      trashed: row.trashed === 1,
      someday: row.start === Start.someday && row.startDate === null,
      when: decodeDate(row.startDate),
      deadline: decodeDate(row.deadline),
      area: row.area,
      areaId: row.areaId,
      tags: splitTags(row.tags),
      notesPreview: notes.slice(0, NOTES_PREVIEW_CHARS),
      hasMoreNotes: notes.length > NOTES_PREVIEW_CHARS,
      created: decodeTimestamp(row.creationDate),
      modified: decodeTimestamp(row.userModificationDate),
      stopped: decodeTimestamp(row.stopDate),
    }),
  };
}

function projectRows(db: Database, where: string, params: Record<string, string | number>) {
  return parseRows(
    ProjectRow,
    db.query(`${PROJECT_SELECT} and ${where} order by p."index"`).all(params),
    "TMTask project",
  );
}

export function getProjects(db: Database, ids: string[]): Project[] {
  if (ids.length === 0) return [];
  const params = Object.fromEntries(ids.map((id, index) => [`$id${index}`, id]));
  return projectRows(db, `p.uuid in (${Object.keys(params).join(", ")})`, params).map(toProject);
}

/** Projects with this exact title created at or after `since` (Unix seconds), newest first. */
export function findNewProjects(db: Database, title: string, since: number): Project[] {
  return projectRows(db, "p.title = $title and p.creationDate >= $since", {
    $title: title,
    $since: since,
  })
    .map(toProject)
    .toReversed();
}

const AreaRow = z.object({
  id: z.string(),
  title: z.string().nullable(),
  tags: z.string().nullable(),
  openTodos: z.number(),
  openProjects: z.number(),
});

const TagRow = z.object({
  id: z.string(),
  title: z.string().nullable(),
  parent: z.string().nullable(),
});

export interface Tag {
  id: string;
  title: string;
  parent?: string;
}

export function listTags(db: Database): Tag[] {
  return parseRows(
    TagRow,
    db
      .query(
        `select t.uuid as id, t.title, p.title as parent from TMTag t
         left join TMTag p on p.uuid = t.parent order by t."index"`,
      )
      .all(),
    "TMTag",
  ).map((row) => ({ id: row.id, title: row.title ?? "", ...compact({ parent: row.parent }) }));
}

export type MetadataType = "projects" | "areas" | "tags";

export function listMetadata(db: Database, type: MetadataType): unknown[] {
  if (type === "projects") {
    return projectRows(db, "p.trashed = 0 and p.status = 0", {}).map(toProject);
  }
  if (type === "areas") {
    return parseRows(
      AreaRow,
      db
        .query(
          `select a.uuid as id, a.title,
              (select group_concat(tag.title, '${SEPARATOR}') from TMAreaTag at
                join TMTag tag on tag.uuid = at.tags where at.areas = a.uuid) as tags,
              (select count(*) from TMTask t where t.area = a.uuid and t.project is null
                and t.heading is null and t.type = ${TaskType.todo} and t.status = 0
                and t.trashed = 0 and t.rt1_recurrenceRule is null) as openTodos,
              (select count(*) from TMTask p where p.area = a.uuid and p.type = ${TaskType.project}
                and p.status = 0 and p.trashed = 0) as openProjects
            from TMArea a order by a."index"`,
        )
        .all(),
      "TMArea",
    ).map((row) => ({
      id: row.id,
      title: row.title ?? "",
      openTodos: row.openTodos,
      openProjects: row.openProjects,
      ...compact({ tags: splitTags(row.tags) }),
    }));
  }
  return listTags(db);
}

const CreatedRow = z.object({ id: z.string(), title: z.string().nullable() });

/** Todos with one of these titles created at or after `since` (Unix seconds), oldest first. */
export function newTodos(
  db: Database,
  titles: string[],
  since: number,
): { id: string; title: string }[] {
  if (titles.length === 0) return [];
  const params = Object.fromEntries(titles.map((title, index) => [`$title${index}`, title]));
  return parseRows(
    CreatedRow,
    db
      .query(
        `select uuid as id, title from TMTask where type = ${TaskType.todo}
         and creationDate >= $since and title in (${Object.keys(params).join(", ")})
         order by creationDate, "index"`,
      )
      .all({ ...params, $since: since }),
    "TMTask",
  ).map((row) => ({ id: row.id, title: row.title ?? "" }));
}

const ModifiedRow = z.object({ id: z.string(), modified: z.number().nullable() });

/** Each task's `userModificationDate`, the signal a write has landed. Absent ids are omitted. */
export function modificationTimes(db: Database, ids: string[]): Map<string, number | null> {
  if (ids.length === 0) return new Map();
  const params = Object.fromEntries(ids.map((id, index) => [`$id${index}`, id]));
  const rows = parseRows(
    ModifiedRow,
    db
      .query(
        `select uuid as id, userModificationDate as modified from TMTask where uuid in (${Object.keys(params).join(", ")})`,
      )
      .all(params),
    "TMTask",
  );
  return new Map(rows.map((row) => [row.id, row.modified]));
}
