import type { Database } from "bun:sqlite";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ensureThingsRunning } from "../../scripts/ensure-running";
import { buildAttribution } from "../../scripts/inbox";
import { REORDER_MECHANISM, reorder } from "../../scripts/reorder";
import { coerceAttributes, DEFAULT_LINK_BASE, openInBackground } from "../../scripts/url";
import {
  findNewProjects,
  findTodos,
  getProjects,
  getTodo,
  getTodos,
  LISTS,
  listMetadata,
  listTodos,
  modificationTimes,
  newTodos,
  queryLogbook,
  searchTodos,
} from "../db/queries";
import { thingsDatabase } from "../db/store";
import { runScript } from "./jxa";
import { changedIds, LANDING_TIMEOUT_MS, type Sleep, waitFor } from "./landing";
import { requireTags, type TagRequirer } from "./tags";

const TODO_LINK_BASE = process.env.THINGS_LINK_BASE ?? DEFAULT_LINK_BASE;

// Things URL scheme rate limit: 250 operations per 10 seconds.
const BATCH_SIZE = 250;
const BATCH_DELAY_MS = 10_000;

export function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

function jsonResult(value: unknown) {
  return textResult(JSON.stringify(value));
}

function link(id: string): string {
  return `${TODO_LINK_BASE}${id}`;
}

/**
 * Ceiling on a read's serialized payload. The payload travels as a JSON string
 * nested in the JSON-RPC envelope, so escaping can roughly double it, and a
 * proxy framing the line with Go's default `bufio.Scanner` drops anything past
 * 64KB without saying why. Half of that leaves room for the escaping and the
 * envelope. Tunable: raise it once every hop in the path reads longer lines.
 */
const MAX_PAYLOAD_BYTES = 32_768;

/** Headroom for the truncation wrapper's own keys, which the fit search omits. */
const WRAPPER_RESERVE_BYTES = 512;

function payloadBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value));
}

/**
 * The items a read returned: a bare array, or the `items` field of a shape that
 * carries a count alongside them.
 */
const ItemList = z.array(z.unknown());
const ItemsField = z.looseObject({ items: ItemList });
const Siblings = z.record(z.string(), z.unknown());

function readItems(payload: unknown): unknown[] | null {
  const bare = ItemList.safeParse(payload);
  if (bare.success) return bare.data;
  return ItemsField.safeParse(payload).data?.items ?? null;
}

/** Largest prefix of `items` that serializes within the budget. */
function fittingCount(items: unknown[]): number {
  const budget = MAX_PAYLOAD_BYTES - WRAPPER_RESERVE_BYTES;
  let low = 0;
  let high = items.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (payloadBytes(items.slice(0, mid)) <= budget) low = mid;
    else high = mid - 1;
  }
  return low;
}

/** What a capped read returns in place of the payload that overran the budget. */
export const TruncatedPayload = z.looseObject({
  truncated: z.literal(true),
  returned: z.number(),
  total: z.number(),
  note: z.string(),
  items: ItemList,
});
export type TruncatedPayload = z.infer<typeof TruncatedPayload>;

/**
 * Caps a read at {@link MAX_PAYLOAD_BYTES}, dropping items from the end and
 * saying so. An uncapped read of the logbook runs to megabytes, which a client
 * sees as a failure carrying no detail rather than as too much data.
 *
 * A payload within budget is returned untouched, so the common case keeps the
 * shape callers already parse.
 */
// The within-budget branch returns the payload as it arrived, so only the
// capped branch has a shape.
// oxlint-disable-next-line local/no-unknown-returns
export function limitItems(payload: unknown, guidance: string): unknown {
  const items = readItems(payload);
  if (items === null || payloadBytes(payload) <= MAX_PAYLOAD_BYTES) return payload;

  const returned = fittingCount(items);
  const omitted = items.length - returned;
  // A payload that carries its items in a field keeps that field's siblings,
  // so a caller reading `count` still finds how many matched.
  const siblings = Siblings.safeParse(payload).data ?? {};
  return {
    ...siblings,
    truncated: true,
    returned,
    total: items.length,
    note: `${omitted} of ${items.length} items omitted to fit the response budget. ${guidance}`,
    items: items.slice(0, returned),
  };
}

const LANDING_SECONDS = LANDING_TIMEOUT_MS / 1000;

const CREATE_UNCONFIRMED = `Things took the request, but nothing new appeared in its database within ${LANDING_SECONDS}s. Search for the title before retrying, since a retry can create a duplicate.`;

const UPDATE_UNCONFIRMED = `No change appeared for these ids within ${LANDING_SECONDS}s. Things leaves a todo's modification time alone when an update changes nothing, so compare the state returned here with what was asked before retrying.`;

// Explicit `| undefined` on every property: under exactOptionalPropertyTypes an
// optional property rejects an explicit undefined, and the tool handler spreads
// its unset zod-optional arguments in as exactly that.
// oxlint-disable-next-line typescript/consistent-type-definitions -- an interface drops the implicit index signature Object.entries needs below.
export type WriteArgs = {
  title?: string | undefined;
  titles?: string[] | undefined;
  notes?: string | undefined;
  prepend_notes?: string | undefined;
  append_notes?: string | undefined;
  when?: string | undefined;
  deadline?: string | undefined;
  tags?: string[] | undefined;
  add_tags?: string[] | undefined;
  checklist_items?: string[] | undefined;
  prepend_checklist_items?: string[] | undefined;
  append_checklist_items?: string[] | undefined;
  list?: string | undefined;
  list_id?: string | undefined;
  area?: string | undefined;
  area_id?: string | undefined;
  heading?: string | undefined;
  heading_id?: string | undefined;
  todos?: string[] | undefined;
  completed?: boolean | undefined;
  canceled?: boolean | undefined;
};

interface Attribute {
  /** The URL scheme's name for this argument. */
  param: string;
  /** Joins a list value. Things reads tags comma-separated and items one per line. */
  separator?: string;
}

/**
 * The URL-scheme param behind every argument the write tools accept. Things
 * ignores a param it does not recognize and reports success anyway, so a name
 * spelled at a single call site can be wrong for a long time without anything
 * saying so.
 */
export const ATTRIBUTES: Record<keyof WriteArgs, Attribute> &
  Record<string, Attribute | undefined> = {
  title: { param: "title" },
  titles: { param: "titles" },
  notes: { param: "notes" },
  prepend_notes: { param: "prepend-notes" },
  append_notes: { param: "append-notes" },
  when: { param: "when" },
  deadline: { param: "deadline" },
  tags: { param: "tags", separator: "," },
  add_tags: { param: "add-tags", separator: "," },
  checklist_items: { param: "checklist-items" },
  prepend_checklist_items: { param: "prepend-checklist-items" },
  append_checklist_items: { param: "append-checklist-items" },
  list: { param: "list" },
  list_id: { param: "list-id" },
  area: { param: "area" },
  area_id: { param: "area-id" },
  heading: { param: "heading" },
  heading_id: { param: "heading-id" },
  todos: { param: "to-dos" },
  completed: { param: "completed" },
  canceled: { param: "canceled" },
};

export function writeParams(args: WriteArgs): Map<string, string> {
  const params = new Map<string, string>();
  for (const [name, value] of Object.entries<WriteArgs[keyof WriteArgs]>(args)) {
    const attribute = ATTRIBUTES[name];
    if (attribute === undefined || value === undefined) continue;
    params.set(
      attribute.param,
      Array.isArray(value) ? value.join(attribute.separator ?? "\n") : String(value),
    );
  }
  return params;
}

interface HeadingArgs {
  title: string;
  todos?: string[] | undefined;
}

function todoItems(titles: string[]) {
  return titles.map((title) => ({ type: "to-do" as const, attributes: { title } }));
}

/**
 * The JSON command's payload for a project created with headings. A heading
 * exists only as an entry in a project's `items`, and the todos after it up to
 * the next heading are the ones filed under it.
 */
export function buildProjectPayload(params: Map<string, string>, headings: HeadingArgs[]): string {
  const { "to-dos": todos, ...attributes } = Object.fromEntries(params);
  const items = [
    ...todoItems(todos?.split("\n") ?? []),
    ...headings.flatMap((heading) => [
      { type: "heading" as const, attributes: { title: heading.title } },
      ...todoItems(heading.todos ?? []),
    ]),
  ];
  return JSON.stringify([
    { type: "project", attributes: { ...coerceAttributes(attributes), items } },
  ]);
}

/** The JSON command's payload updating each todo, with per-todo attribute overrides. */
export function buildUpdatePayload(
  ids: string[],
  attributes: Map<string, string>,
  overrides = new Map<string, Map<string, string>>(),
): string {
  return JSON.stringify(
    ids.map((id) => ({
      type: "to-do" as const,
      operation: "update" as const,
      id,
      attributes: coerceAttributes(
        Object.fromEntries([...attributes, ...(overrides.get(id) ?? new Map<string, string>())]),
      ),
    })),
  );
}

/**
 * Ensures exactly one of title/titles is provided. The Things URL scheme's
 * behavior when `add` receives both is undocumented and may create extra
 * todos, so reject the combination.
 */
export function validateCaptureTitles(title?: string, titles?: string[]): void {
  if (title !== undefined && titles !== undefined) {
    throw new Error("Provide title (single todo) or titles (multiple todos), not both");
  }
  if ((title?.trim() ?? "") === "" && (titles?.length ?? 0) === 0) {
    throw new Error("title or titles is required");
  }
  if (titles) validateNonBlank(titles, "titles");
}

/**
 * Rejects blank entries before they reach Things, which takes a blank id
 * silently and a blank title as a nameless todo the user then has to find.
 */
export function validateNonBlank(values: string[], field: string): void {
  for (const [index, value] of values.entries()) {
    if (value.trim() === "") {
      throw new Error(
        `${field}[${index}] must be a non-empty string, got ${JSON.stringify(value)}`,
      );
    }
  }
}

const DATELESS_SCHEDULES = new Set(["anytime", "someday"]);

/**
 * Appends a reminder to the `when` value as `when@HH:MM`, the URL scheme's only
 * way to set one. A reminder needs a date. `fallback` supplies the date the
 * todo already has when the caller leaves `when` out.
 */
export function scheduleWithReminder(
  when: string | undefined,
  reminder: string | undefined,
  fallback: string | null | undefined,
): string | undefined {
  if (reminder === undefined) return when;
  const date = when ?? fallback;
  if (date === undefined || date === null || DATELESS_SCHEDULES.has(date)) {
    throw new Error("A reminder needs a date. Pass when with a day, such as today or 2026-07-31.");
  }
  if (date.includes("@")) {
    throw new Error("Give the time in reminder or in when, not both");
  }
  return `${date}@${reminder}`;
}

const isoDate = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: "must be an ISO 8601 date",
});

/**
 * Things takes a blank id silently, so a write carrying one reports success
 * having changed nothing.
 */
const todoIds = z.array(z.string().trim().min(1)).min(1);

const whenDescription =
  "Schedule: today, tomorrow, evening, anytime, someday, yyyy-mm-dd, or natural language like 'next week'";

const reminderParameter = z
  .string()
  .regex(/^([01]?\d|2[0-3]):[0-5]\d$/, "must be a 24-hour time such as 16:00")
  .optional()
  .describe(
    "Reminder time, 24-hour HH:MM. Combines with when, and needs a day: without when it uses the todo's current date (add_todo defaults to today).",
  );

const tagsDescription = "Tag names; each must already exist in Things unless create_tags is set";

const listDescription =
  "Move the todo into this project or area, named exactly as Things holds it. Prefer list_id when an id is at hand: a name Things does not match is ignored without comment.";

const listIdDescription = "Move the todo into the project or area with this id";

const headingDescription =
  "Heading title within the target project, matched exactly. Things ignores a heading it does not find and files the todo at the project's top level without comment, so prefer heading_id when an id is at hand.";

const headingIdDescription =
  "Heading id within the target project, as list reads return it. Takes precedence over heading.";

/** Checklist additions leave the existing items alone, unlike `checklist_items`. */
function checklistAdditions(position: "top" | "bottom") {
  return z
    .array(z.string())
    .optional()
    .describe(`Adds checklist items at the ${position}, keeping the existing ones`);
}

const createTagsDescription =
  "Create any tag that does not exist yet in Things. Without it, an unknown tag fails the call.";

const limitParameter = z
  .number()
  .int()
  .positive()
  .optional()
  .describe("Return at most this many todos");

const includeLogbookParameter = z
  .boolean()
  .optional()
  .describe("Also return completed and canceled todos, which are otherwise excluded");

/** What the tools need from Things, injectable for tests. */
export interface ThingsClient {
  /** Runs a query against Things' database, opened read-only. */
  read<T>(query: (db: Database) => T): T;
  /** Hands a URL-scheme command to Things without bringing it forward. */
  send(command: string, params: Map<string, string>): Promise<void>;
  requireTags: TagRequirer;
  sleep: Sleep;
  /** Unix seconds, compared against a created item's `creationDate`. */
  now(): number;
  /** Moves todos to the Trash through Apple Events, the URL scheme having no delete. */
  deleteTodos(ids: string[]): Promise<void>;
}

const defaultClient: ThingsClient = {
  read: (query) => query(thingsDatabase()),
  send: openInBackground,
  requireTags,
  sleep: Bun.sleep,
  now: () => Date.now() / 1000,
  deleteTodos: async (ids) => {
    await ensureThingsRunning();
    await runScript("delete-todos.js", ids);
  },
};

/** Fails on ids Things does not hold, which an update would otherwise skip without a word. */
function requireKnownIds(known: Map<string, unknown>, ids: string[]): void {
  const unknown = ids.filter((id) => !known.has(id));
  if (unknown.length > 0) throw new Error(`Todo not found: ${unknown.join(", ")}`);
}

/** Sends an update and returns the ids whose modification time never moved. */
async function sendAndAwaitChange(
  client: ThingsClient,
  ids: string[],
  dispatches: [string, Map<string, string>][],
): Promise<string[]> {
  const before = client.read((db) => modificationTimes(db, ids));
  requireKnownIds(before, ids);
  for (const [index, [command, params]] of dispatches.entries()) {
    // oxlint-disable-next-line no-await-in-loop -- deliberate pacing: the Things URL scheme drops batches sent back to back.
    if (index > 0) await client.sleep(BATCH_DELAY_MS);
    // oxlint-disable-next-line no-await-in-loop -- batches go out in order, one rate-limit window apart.
    await client.send(command, params);
  }
  const changed = () =>
    changedIds(
      ids,
      before,
      client.read((db) => modificationTimes(db, ids)),
    );
  await waitFor(() => (changed().length === ids.length ? true : null), client.sleep);
  const landed = new Set(changed());
  return ids.filter((id) => !landed.has(id));
}

function updateOutcome(client: ThingsClient, ids: string[], unconfirmed: string[]) {
  return limitItems(
    {
      confirmed: unconfirmed.length === 0,
      unconfirmed: unconfirmed.length > 0 ? unconfirmed : undefined,
      note: unconfirmed.length > 0 ? UPDATE_UNCONFIRMED : undefined,
      items: client.read((db) => getTodos(db, ids)),
    },
    "Read the remaining todos with get_todo.",
  );
}

/**
 * Sends an `add` and waits for todos with these titles to appear, skipping any
 * that already existed. Returns the new ids in creation order, or the ones that
 * appeared before the timeout.
 */
async function sendAndAwaitCreation(
  client: ThingsClient,
  titles: string[],
  params: Map<string, string>,
): Promise<string[]> {
  // creationDate and the clock read here can straddle a second, so look back one.
  const since = client.now() - 1;
  const existing = new Set(client.read((db) => newTodos(db, titles, since)).map((todo) => todo.id));
  await client.send("add", params);

  const created = () =>
    client
      .read((db) => newTodos(db, titles, since))
      .filter((todo) => !existing.has(todo.id))
      .map((todo) => todo.id);
  return (
    (await waitFor(() => {
      const ids = created();
      return ids.length >= titles.length ? ids : null;
    }, client.sleep)) ?? created()
  );
}

export function registerTools(server: McpServer, client: ThingsClient = defaultClient): void {
  server.registerTool(
    "list_todos",
    {
      title: "List todos in a built-in list",
      description:
        "Read the todos in a built-in Things list, in the order Things shows them. Each todo carries its project, area, and heading (names and ids), schedule, reminder, deadline, tags, checklist progress, and a notes preview, with get_todo serving one todo's full notes. The logbook is absent here because it can hold tens of thousands of items with nothing to narrow by. Use query_logbook, which bounds by date.",
      inputSchema: {
        list: z.enum(LISTS),
        limit: limitParameter,
      },
      annotations: { readOnlyHint: true },
    },
    ({ list, limit }) =>
      jsonResult(
        limitItems(
          client.read((db) => listTodos(db, list, limit)),
          "Pass a limit, or use find_todos to narrow by tag or project.",
        ),
      ),
  );

  server.registerTool(
    "get_todo",
    {
      title: "Read one todo in full",
      description:
        "Read one todo by id, with its full notes, checklist items, and dates. The counterpart to the previews the list reads return. Works for completed and trashed todos too.",
      inputSchema: {
        id: z.string().trim().min(1).describe("Todo id, as returned by any list read"),
      },
      annotations: { readOnlyHint: true },
    },
    ({ id }) => jsonResult(client.read((db) => getTodo(db, id))),
  );

  server.registerTool(
    "find_todos",
    {
      title: "Find todos by tag, project, or area",
      description:
        "Find open todos by tag, by project name (including todos under its headings), or by area name. An area returns only the todos filed directly in it, since a todo inside one of its projects belongs to that project. Names match case-insensitively.",
      inputSchema: {
        by: z.enum(["tag", "project", "area"]),
        value: z.string().describe("Tag, project, or area name"),
        include_logbook: includeLogbookParameter,
        limit: limitParameter,
      },
      annotations: { readOnlyHint: true },
    },
    ({ by, value, include_logbook, limit }) =>
      jsonResult(
        limitItems(
          client.read((db) =>
            findTodos(db, by, value, { includeLogbook: include_logbook ?? false, limit }),
          ),
          "Search a narrower tag or project, or leave include_logbook unset to skip completed todos.",
        ),
      ),
  );

  server.registerTool(
    "search_todos",
    {
      title: "Search todos by text",
      description:
        "Find todos whose title or notes contain a substring, case-insensitively, most recently modified first. Literal matching, not a word or fuzzy search.",
      inputSchema: {
        text: z.string().trim().min(1).describe("Substring to look for"),
        field: z
          .enum(["title", "notes", "both"])
          .optional()
          .describe("Where to look. Defaults to both."),
        include_logbook: includeLogbookParameter,
        limit: limitParameter,
      },
      annotations: { readOnlyHint: true },
    },
    ({ text, field, include_logbook, limit }) =>
      jsonResult(
        limitItems(
          client.read((db) =>
            searchTodos(db, text, { field, includeLogbook: include_logbook ?? false, limit }),
          ),
          "Search a longer or more distinctive substring, or set field to title only.",
        ),
      ),
  );

  server.registerTool(
    "query_logbook",
    {
      title: "Query completed todos",
      description:
        "Read completed and canceled todos stopped within a date range, newest first. A bare date covers that whole local day. Optionally filter by a notes substring.",
      inputSchema: {
        start: isoDate.describe("Start of range, ISO 8601 (e.g. 2026-07-01)"),
        end: isoDate.describe("End of range, ISO 8601. A bare date includes that whole day."),
        notes_contains: z
          .string()
          .optional()
          .describe(
            "Only todos whose notes contain this substring, matched case-sensitively against the notes alone. Matching todos return their full notes.",
          ),
        limit: limitParameter,
      },
      annotations: { readOnlyHint: true },
    },
    ({ start, end, notes_contains, limit }) =>
      jsonResult(
        limitItems(
          client.read((db) =>
            queryLogbook(db, start, end, { notesContains: notes_contains, limit }),
          ),
          "Results run newest first. To continue backwards, re-query with end set to the stopped time of the last item returned.",
        ),
      ),
  );

  server.registerTool(
    "list_metadata",
    {
      title: "List projects, areas, or tags",
      description:
        "List open projects, areas, or tags with their ids. Projects carry their area and open todo count, areas their open todo and project counts, and tags their parent tag.",
      inputSchema: {
        type: z.enum(["projects", "areas", "tags"]),
      },
      annotations: { readOnlyHint: true },
    },
    ({ type }) => jsonResult(client.read((db) => listMetadata(db, type))),
  );

  server.registerTool(
    "add_todo",
    {
      title: "Create a todo",
      description:
        "Create a todo and return its id and stored state. Goes to the inbox unless when/list places it elsewhere. For quick captures that should carry Claude attribution, use capture_inbox instead.",
      inputSchema: {
        title: z.string().trim().min(1),
        notes: z.string().optional().describe("Markdown supported, max 10,000 chars"),
        when: z.string().optional().describe(whenDescription),
        reminder: reminderParameter,
        deadline: z.string().optional().describe("yyyy-mm-dd"),
        tags: z.array(z.string()).optional().describe(tagsDescription),
        create_tags: z.boolean().optional().describe(createTagsDescription),
        checklist_items: z.array(z.string()).optional().describe("Max 100"),
        list: z.string().optional().describe("Project name to file under (projects only)"),
        list_id: z.string().optional().describe("Project or area ID (required for areas)"),
        heading: z.string().optional().describe(headingDescription),
        heading_id: z.string().optional().describe(headingIdDescription),
      },
    },
    async ({ reminder, ...args }) => {
      const when = scheduleWithReminder(args.when, reminder, "today");
      const params = writeParams({
        ...args,
        when,
        tags: args.tags && (await client.requireTags(args.tags, args.create_tags ?? false)),
      });
      const [id] = await sendAndAwaitCreation(client, [args.title], params);
      if (id === undefined) return jsonResult({ confirmed: false, note: CREATE_UNCONFIRMED });
      return jsonResult({
        confirmed: true,
        link: link(id),
        todo: client.read((db) => getTodo(db, id)),
      });
    },
  );

  server.registerTool(
    "add_project",
    {
      title: "Create a project",
      description:
        "Create a project, optionally with initial todos and headings, and return its id and stored state. Headings can only be created here: Things offers no way to add one to an existing project.",
      inputSchema: {
        title: z.string().trim().min(1),
        notes: z.string().optional(),
        when: z.string().optional().describe(whenDescription),
        deadline: z.string().optional().describe("yyyy-mm-dd"),
        area: z.string().optional().describe("Area name to file under"),
        area_id: z.string().optional(),
        tags: z.array(z.string()).optional().describe(tagsDescription),
        create_tags: z.boolean().optional().describe(createTagsDescription),
        todos: z
          .array(z.string())
          .optional()
          .describe("Initial todo titles, filed above the first heading"),
        headings: z
          .array(
            z.object({
              title: z.string().trim().min(1),
              todos: z.array(z.string()).optional().describe("Todo titles under this heading"),
            }),
          )
          .optional()
          .describe("Headings in order, each with the todos filed under it"),
      },
    },
    async ({ headings, ...args }) => {
      if (args.todos) validateNonBlank(args.todos, "todos");
      for (const [index, heading] of (headings ?? []).entries()) {
        if (heading.todos) validateNonBlank(heading.todos, `headings[${index}].todos`);
      }
      const params = writeParams({
        ...args,
        tags: args.tags && (await client.requireTags(args.tags, args.create_tags ?? false)),
      });

      const since = client.now() - 1;
      const existing = new Set(
        client.read((db) => findNewProjects(db, args.title, since)).map((project) => project.id),
      );
      // add-project has no heading param. The JSON command is the only write
      // that creates a heading.
      await (headings === undefined || headings.length === 0
        ? client.send("add-project", params)
        : client.send("json", new Map([["data", buildProjectPayload(params, headings)]])));

      const project = await waitFor(
        () =>
          client
            .read((db) => findNewProjects(db, args.title, since))
            .find((candidate) => !existing.has(candidate.id)) ?? null,
        client.sleep,
      );
      if (project === null) return jsonResult({ confirmed: false, note: CREATE_UNCONFIRMED });
      return jsonResult({ confirmed: true, link: link(project.id), project });
    },
  );

  server.registerTool(
    "update_project",
    {
      title: "Update a project",
      description:
        "Update one project: retitle, edit notes, reschedule, retag, move to another area, complete, or cancel. Returns the project's stored state once the change lands. Things refuses to complete a project while any child todo is open.",
      inputSchema: {
        id: z.string().trim().min(1).describe("Project id, as returned by list_metadata"),
        title: z.string().optional(),
        notes: z.string().optional().describe("Replaces existing notes"),
        prepend_notes: z.string().optional(),
        append_notes: z.string().optional(),
        when: z.string().optional().describe(whenDescription),
        deadline: z.string().optional().describe("yyyy-mm-dd"),
        tags: z.array(z.string()).optional().describe(`Replaces existing tags. ${tagsDescription}`),
        add_tags: z
          .array(z.string())
          .optional()
          .describe(`Adds to existing tags. ${tagsDescription}`),
        create_tags: z.boolean().optional().describe(createTagsDescription),
        area: z
          .string()
          .optional()
          .describe(
            "Move the project into this area, named exactly as Things holds it. Prefer area_id when an id is at hand: a name Things does not match is ignored without comment.",
          ),
        area_id: z.string().optional().describe("Move the project into the area with this id"),
        completed: z.boolean().optional(),
        canceled: z.boolean().optional(),
      },
    },
    async ({ id, create_tags, ...rest }) => {
      if (writeParams(rest).size === 0) {
        throw new Error("At least one attribute to update is required");
      }
      const createMissing = create_tags ?? false;
      const params = writeParams({
        ...rest,
        tags: rest.tags && (await client.requireTags(rest.tags, createMissing)),
        add_tags: rest.add_tags && (await client.requireTags(rest.add_tags, createMissing)),
      });
      params.set("id", id);

      const unconfirmed = await sendAndAwaitChange(client, [id], [["update-project", params]]);
      const [project] = client.read((db) => getProjects(db, [id]));
      return jsonResult({
        confirmed: unconfirmed.length === 0,
        note: unconfirmed.length > 0 ? UPDATE_UNCONFIRMED : undefined,
        link: link(id),
        project,
      });
    },
  );

  server.registerTool(
    "update_todos",
    {
      title: "Update todos",
      description:
        "Update one or more todos: retitle, edit notes, reschedule (when), set a reminder, set deadline, retag, move to another project, area, or heading, complete, or cancel. Returns each todo's stored state once the change lands. An unknown id fails the call with nothing written. A heading applies only within the todo's project, so pair it with list or list_id to move a todo under a heading in another project. Multiple IDs batch through the JSON command, rate-limited to 250 operations per 10 seconds. Repeating todos cannot have when/deadline updated.",
      inputSchema: {
        ids: todoIds,
        title: z.string().optional(),
        notes: z.string().optional().describe("Replaces existing notes"),
        prepend_notes: z.string().optional(),
        append_notes: z.string().optional(),
        when: z.string().optional().describe(whenDescription),
        reminder: reminderParameter,
        deadline: z.string().optional().describe("yyyy-mm-dd"),
        tags: z.array(z.string()).optional().describe(`Replaces existing tags. ${tagsDescription}`),
        add_tags: z
          .array(z.string())
          .optional()
          .describe(`Adds to existing tags. ${tagsDescription}`),
        create_tags: z.boolean().optional().describe(createTagsDescription),
        checklist_items: z.array(z.string()).optional().describe("Replaces existing checklist"),
        prepend_checklist_items: checklistAdditions("top"),
        append_checklist_items: checklistAdditions("bottom"),
        list: z.string().optional().describe(listDescription),
        list_id: z.string().optional().describe(listIdDescription),
        heading: z.string().optional().describe(headingDescription),
        heading_id: z.string().optional().describe(headingIdDescription),
        completed: z.boolean().optional(),
        canceled: z.boolean().optional(),
      },
    },
    async ({ ids, create_tags, reminder, ...rest }) => {
      if (writeParams(rest).size === 0 && reminder === undefined) {
        throw new Error("At least one attribute to update is required");
      }

      // A reminder without a when keeps each todo's own date.
      const schedules = new Map<string, Map<string, string>>();
      if (reminder !== undefined) {
        const current = client.read((db) => getTodos(db, ids));
        for (const todo of current) {
          const when = scheduleWithReminder(rest.when, reminder, todo.when);
          if (when !== undefined) schedules.set(todo.id, new Map([["when", when]]));
        }
      }

      // Both tag fields resolve up front. A rejection landing partway through
      // the batch loop would leave the earlier chunks already written.
      const createMissing = create_tags ?? false;
      const attributes = writeParams({
        ...rest,
        tags: rest.tags && (await client.requireTags(rest.tags, createMissing)),
        add_tags: rest.add_tags && (await client.requireTags(rest.add_tags, createMissing)),
      });

      const [only] = ids;
      const dispatches: [string, Map<string, string>][] =
        ids.length === 1 && only !== undefined
          ? [["update", new Map([...attributes, ...(schedules.get(only) ?? []), ["id", only]])]]
          : chunk(ids, BATCH_SIZE).map((batch) => [
              "json",
              new Map([["data", buildUpdatePayload(batch, attributes, schedules)]]),
            ]);

      const unconfirmed = await sendAndAwaitChange(client, ids, dispatches);
      return jsonResult(updateOutcome(client, ids, unconfirmed));
    },
  );

  server.registerTool(
    "capture_inbox",
    {
      title: "Capture to inbox with Claude attribution",
      description:
        "Quick-capture one or more todos to the inbox and return their ids and stored state. Each todo is tagged 'claude'; pass session_id (and directory) to append resume attribution to the notes.",
      inputSchema: {
        title: z.string().optional().describe("Single todo title"),
        titles: z.array(z.string()).optional().describe("Multiple todo titles"),
        notes: z.string().optional(),
        tags: z
          .array(z.string())
          .optional()
          .describe(`Extra tags beyond 'claude'. ${tagsDescription}`),
        create_tags: z.boolean().optional().describe(createTagsDescription),
        checklist_items: z.array(z.string()).optional(),
        // Blank strings are rejected rather than ignored. Both are read for
        // truthiness below, so a blank one would drop the attribution the
        // caller asked for without saying anything.
        session_id: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe("Claude session ID for attribution"),
        directory: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe(
            "Absolute path the resume command should cd into. Omit it and the resume command carries no cd.",
          ),
      },
    },
    async (args) => {
      validateCaptureTitles(args.title, args.titles);

      // Lowercase to match the tag Things stores. resolveTags folds case, so a
      // caller naming it too gets one tag rather than two spellings of it.
      const tags = await client.requireTags(
        ["claude", ...(args.tags ?? [])],
        args.create_tags ?? false,
      );

      let notes = args.notes;
      if (args.session_id != null && args.session_id !== "") {
        const attribution = buildAttribution(args.session_id, args.directory);
        notes = notes != null && notes !== "" ? `${notes}\n\n${attribution}` : attribution;
      }

      const params = writeParams({ ...args, tags, notes });
      const titles = args.titles ?? (args.title === undefined ? [] : [args.title]);
      const ids = await sendAndAwaitCreation(client, titles, params);
      return jsonResult({
        confirmed: ids.length >= titles.length,
        note: ids.length < titles.length ? CREATE_UNCONFIRMED : undefined,
        links: ids.map(link),
        items: client.read((db) => getTodos(db, ids)),
      });
    },
  );

  server.registerTool(
    "reorder_todos",
    {
      title: "Reorder todos to the top of a list",
      description: `Move todos to the top of Today, Anytime, or Someday in the given order. Use the list matching the todos' current scheduling state. ${REORDER_MECHANISM}`,
      inputSchema: {
        ids: todoIds.describe("Todo IDs in desired top-to-bottom order"),
        list: z.enum(["today", "anytime", "someday"]).default("today"),
      },
    },
    async ({ ids, list }) => {
      await reorder(list, ids, async (command, params) => {
        const unconfirmed = await sendAndAwaitChange(client, ids, [[command, params]]);
        if (unconfirmed.length > 0) {
          throw new Error(
            `Reordering stopped: ${unconfirmed.join(", ")} did not move within ${LANDING_SECONDS}s, so the next step was not sent. Read the todos before retrying.`,
          );
        }
      });
      return jsonResult({
        confirmed: true,
        list,
        items: client
          .read((db) => getTodos(db, ids))
          .map((todo) => ({ id: todo.id, title: todo.title, list: todo.list })),
      });
    },
  );

  server.registerTool(
    "delete_todos",
    {
      title: "Delete todos",
      description:
        "Move todos to the Trash, where they stay recoverable until it is emptied. An unknown id fails the call with nothing deleted. Prefer update_todos with canceled to keep a todo in the logbook; delete only what should leave no record.",
      inputSchema: { ids: todoIds },
      annotations: { destructiveHint: true },
    },
    async ({ ids }) => {
      await client.deleteTodos(ids);
      const trashed = () => client.read((db) => getTodos(db, ids));
      const landed = await waitFor(() => {
        const todos = trashed();
        return todos.every((todo) => todo.trashed === true) ? todos : null;
      }, client.sleep);
      const items = (landed ?? trashed()).map((todo) => ({
        id: todo.id,
        title: todo.title,
        trashed: todo.trashed === true,
      }));
      return jsonResult({ confirmed: landed !== null, items });
    },
  );
}
