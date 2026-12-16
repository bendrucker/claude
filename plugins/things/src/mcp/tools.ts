import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ensureThingsRunning } from "../../scripts/ensure-running";
import { buildAttribution } from "../../scripts/inbox";
import { REORDER_MECHANISM, reorder } from "../../scripts/reorder";
import {
  buildJsonPayload,
  coerceAttributes,
  DEFAULT_LINK_BASE,
  dispatch,
  warnFallback,
} from "../../scripts/url";
import type { DispatchResult } from "../../scripts/url";
import { runScript } from "./jxa";
import { markRepeating } from "./repeating";
import { requireTags } from "./tags";
import type { TagRequirer } from "./tags";

const LIST_IDS = {
  inbox: "TMInboxListSource",
  today: "TMTodayListSource",
  anytime: "TMNextListSource",
  upcoming: "TMCalendarListSource",
  someday: "TMSomedayListSource",
} as const;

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
  if (bare.success) {
    return bare.data;
  }
  return ItemsField.safeParse(payload).data?.items ?? null;
}

/** Largest prefix of `items` that serializes within the budget. */
function fittingCount(items: unknown[]): number {
  const budget = MAX_PAYLOAD_BYTES - WRAPPER_RESERVE_BYTES;
  let low = 0;
  let high = items.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (payloadBytes(items.slice(0, mid)) <= budget) {
      low = mid;
    } else {
      high = mid - 1;
    }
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
// oxlint-disable-next-line quality/no-unknown-returns
export function limitItems(payload: unknown, guidance: string): unknown {
  const items = readItems(payload);
  if (items === null || payloadBytes(payload) <= MAX_PAYLOAD_BYTES) {
    return payload;
  }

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

/**
 * Surfaces the dispatch outcome without retrying: an xcall round trip that
 * produced no output is reported as a failure, since the todo may or may not
 * exist.
 */
function writeResult(result: DispatchResult, action: string) {
  warnFallback(result);
  if (result.viaXcall && (result.output == null || result.output === "")) {
    throw new Error(
      `${action}: xcall returned no output. The operation may not have applied. ` +
        "Do not retry until the cause is understood (retries create duplicates).",
    );
  }
  if (result.id != null && result.id !== "") {
    return textResult(`${action}: ${TODO_LINK_BASE}${result.id}`);
  }
  if (result.output != null && result.output !== "") {
    return textResult(`${action}: ${result.output}`);
  }
  return textResult(`${action}: dispatched via Launch Services (no callback confirmation)`);
}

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
    if (attribute === undefined || value === undefined) {
      continue;
    }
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
  if (titles) {
    validateNonBlank(titles, "titles");
  }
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

/**
 * A date `new Date` cannot parse becomes `Invalid Date`, and every comparison
 * against one is false. `query-logbook.js` would then skip its early
 * termination and walk all 10k+ completed todos, which is the scan the date
 * range exists to avoid. Rejecting here keeps that out of the JXA script, whose
 * ES5 dialect makes the check awkward to express.
 */
const isoDate = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: "must be an ISO 8601 date",
});

/**
 * Things takes a blank id silently, so a write carrying one reports success
 * having changed nothing. Rejecting in the schema keeps the request out of the
 * handler, which is where Things gets launched.
 */
const todoIds = z.array(z.string().trim().min(1)).min(1);

const whenDescription =
  "Schedule: today, tomorrow, evening, anytime, someday, yyyy-mm-dd, or natural language like 'next week'";

const tagsDescription = "Tag names; each must already exist in Things unless create_tags is set";

const listDescription =
  "Move the todo into this project or area, named exactly as Things holds it. Prefer list_id when an id is at hand: a name Things does not match is ignored without comment.";

const listIdDescription = "Move the todo into the project or area with this id";

const headingDescription =
  "Heading title within the target project, matched exactly. Things ignores a heading it does not find and files the todo at the project's top level without comment, so prefer heading_id when an id is at hand.";

const headingIdDescription = "Heading id within the target project. Takes precedence over heading.";

/** Checklist additions leave the existing items alone, unlike `checklist_items`. */
function checklistAdditions(position: "top" | "bottom") {
  return z
    .array(z.string())
    .optional()
    .describe(`Adds checklist items at the ${position}, keeping the existing ones`);
}

const createTagsDescription =
  "Create any tag that does not exist yet in Things. Without it, an unknown tag fails the call.";

/**
 * A limit stops the JXA walk rather than trimming the response, and each todo
 * the walk visits costs several Apple Events. Passing one is what makes a large
 * list affordable, so it reads as a scan bound rather than a display bound.
 */
const limitParameter = z
  .number()
  .int()
  .positive()
  .optional()
  .describe("Stop after this many todos, bounding the scan and not just the response");

function limitArgs(limit: number | undefined): string[] {
  return limit === undefined ? [] : ["--limit", String(limit)];
}

/** What a write tool needs from Things, injectable for tests. */
export interface ThingsClient {
  ensureRunning(): Promise<void>;
  dispatch(command: string, params: Map<string, string>): Promise<DispatchResult>;
  requireTags: TagRequirer;
  /** Waits out the URL scheme's rate limit between batches. */
  pace(ms: number): Promise<void>;
  /** Moves todos to the Trash through Apple Events, the URL scheme having no delete. */
  deleteTodos(ids: string[]): Promise<void>;
}

const defaultClient: ThingsClient = {
  ensureRunning: ensureThingsRunning,
  dispatch,
  requireTags,
  pace: Bun.sleep,
  deleteTodos: async (ids) => {
    await runScript("delete-todos.js", ids);
  },
};

export function registerTools(server: McpServer, client: ThingsClient = defaultClient): void {
  server.registerTool(
    "list_todos",
    {
      title: "List todos in a built-in list",
      description:
        "Read the todos in a built-in Things list. Marks each instance of a repeating todo with repeating: true. Returns a notes preview per todo, with get_todo serving one todo's full notes. The logbook is absent here because it can hold tens of thousands of items with nothing to narrow by. Use query_logbook, which bounds by date.",
      inputSchema: {
        list: z.enum(["inbox", "today", "anytime", "upcoming", "someday"]),
        limit: limitParameter,
      },
      annotations: { readOnlyHint: true },
    },
    async ({ list, limit }) =>
      jsonResult(
        limitItems(
          markRepeating(await runScript("query-list.js", [LIST_IDS[list], ...limitArgs(limit)])),
          "Pass a limit, or use find_todos to narrow by tag or project.",
        ),
      ),
  );

  server.registerTool(
    "get_todo",
    {
      title: "Read one todo in full",
      description:
        "Read one todo by id, with its full notes and dates. The counterpart to the previews the list reads return. Works for completed todos too. Checklist items are not included: Things' scripting interface cannot read them.",
      inputSchema: {
        id: z.string().trim().min(1).describe("Todo id, as returned by any list read"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => jsonResult(markRepeating(await runScript("get-todo.js", [id]))),
  );

  server.registerTool(
    "find_todos",
    {
      title: "Find todos by tag or project",
      description:
        "Find open todos by tag (searched across Inbox/Today/Anytime/Upcoming/Someday), by project name, or by area name. An area returns only the todos filed directly in it, since a todo inside one of its projects belongs to that project. Set include_logbook to also return completed and cancelled todos. Returns a notes preview per todo, with get_todo serving one todo's full notes.",
      inputSchema: {
        by: z.enum(["tag", "project", "area"]),
        value: z.string().describe("Tag, project, or area name, matched exactly"),
        include_logbook: z
          .boolean()
          .optional()
          .describe("Also return completed and cancelled todos, which are otherwise excluded"),
        limit: limitParameter,
      },
      annotations: { readOnlyHint: true },
    },
    async ({ by, value, include_logbook, limit }) =>
      jsonResult(
        limitItems(
          markRepeating(
            await runScript("find-todos.js", [
              by,
              value,
              ...(include_logbook ? ["--logbook"] : []),
              ...limitArgs(limit),
            ]),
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
        "Find todos whose title or notes contain a substring. Matching is case-sensitive and literal, not a word or fuzzy search. Covers open todos only: Things cannot answer a text search over the logbook in bounded time, so use query_logbook to reach completed todos.",
      inputSchema: {
        text: z.string().trim().min(1).describe("Substring to look for"),
        field: z
          .enum(["name", "notes", "both"])
          .optional()
          .describe("Where to look. Defaults to both."),
        limit: limitParameter,
      },
      annotations: { readOnlyHint: true },
    },
    async ({ text, field, limit }) =>
      jsonResult(
        limitItems(
          markRepeating(
            await runScript("search-todos.js", [
              text,
              ...(field === undefined ? [] : ["--field", field]),
              ...limitArgs(limit),
            ]),
          ),
          "Search a longer or more distinctive substring, or set field to name only.",
        ),
      ),
  );

  server.registerTool(
    "query_logbook",
    {
      title: "Query completed todos",
      description:
        "Read completed todos from the logbook within a date range, newest first with early termination. Optionally filter by a notes substring.",
      inputSchema: {
        start: isoDate.describe("Start of range, ISO 8601 (e.g. 2026-07-01)"),
        end: isoDate.describe("End of range, ISO 8601"),
        notes_contains: z
          .string()
          .optional()
          .describe(
            "Only todos whose notes contain this substring. Matched literally and case-sensitively against the notes alone, never the title.",
          ),
        limit: limitParameter,
      },
      annotations: { readOnlyHint: true },
    },
    async ({ start, end, notes_contains, limit }) =>
      jsonResult(
        limitItems(
          await runScript("query-logbook.js", [
            start,
            end,
            ...(notes_contains !== undefined ? ["--notes-contains", notes_contains] : []),
            ...limitArgs(limit),
          ]),
          "Results run newest first. To continue backwards, re-query with end set to the completionDate of the last item returned.",
        ),
      ),
  );

  server.registerTool(
    "list_metadata",
    {
      title: "List projects, areas, or tags",
      description: "List all projects, areas, or tags with their IDs.",
      inputSchema: {
        type: z.enum(["projects", "areas", "tags"]),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ type }) => jsonResult(await runScript("query-metadata.js", [type])),
  );

  server.registerTool(
    "add_todo",
    {
      title: "Create a todo",
      description:
        "Create a todo. Goes to the inbox unless when/list places it elsewhere. For quick captures that should carry Claude attribution, use capture_inbox instead.",
      inputSchema: {
        title: z.string().trim().min(1),
        notes: z.string().optional().describe("Markdown supported, max 10,000 chars"),
        when: z.string().optional().describe(whenDescription),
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
    async (args) => {
      await client.ensureRunning();
      const params = writeParams({
        ...args,
        tags: args.tags && (await client.requireTags(args.tags, args.create_tags ?? false)),
      });
      return writeResult(await client.dispatch("add", params), `Created "${args.title}"`);
    },
  );

  server.registerTool(
    "add_project",
    {
      title: "Create a project",
      description:
        "Create a project, optionally with initial todos and headings. Headings can only be created here: Things offers no way to add one to an existing project.",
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
      if (args.todos) {
        validateNonBlank(args.todos, "todos");
      }
      for (const [index, heading] of (headings ?? []).entries()) {
        if (heading.todos) {
          validateNonBlank(heading.todos, `headings[${index}].todos`);
        }
      }
      await client.ensureRunning();
      const params = writeParams({
        ...args,
        tags: args.tags && (await client.requireTags(args.tags, args.create_tags ?? false)),
      });
      const action = `Created project "${args.title}"`;
      if (headings === undefined || headings.length === 0) {
        return writeResult(await client.dispatch("add-project", params), action);
      }
      // add-project has no heading param, so a project with headings goes
      // through the JSON command, the only write that creates one.
      const data = new Map([["data", buildProjectPayload(params, headings)]]);
      return writeResult(await client.dispatch("json", data), action);
    },
  );

  server.registerTool(
    "update_project",
    {
      title: "Update a project",
      description:
        "Update one project: retitle, edit notes, reschedule, retag, move to another area, complete, or cancel. Things refuses to complete a project while any child todo is open.",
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
      await client.ensureRunning();

      const createMissing = create_tags ?? false;
      const params = writeParams({
        ...rest,
        tags: rest.tags && (await client.requireTags(rest.tags, createMissing)),
        add_tags: rest.add_tags && (await client.requireTags(rest.add_tags, createMissing)),
      });

      params.set("id", id);
      return writeResult(await client.dispatch("update-project", params), `Updated project ${id}`);
    },
  );

  server.registerTool(
    "update_todos",
    {
      title: "Update todos",
      description:
        "Update one or more todos: retitle, edit notes, reschedule (when), set deadline, retag, move to another project, area, or heading, complete, or cancel. A heading applies only within the todo's project, so pair it with list or list_id to move a todo under a heading in another project. Multiple IDs batch through the JSON command, rate-limited to 250 operations per 10 seconds. A todo read with repeating: true is one instance of a repeating todo: open todos sharing its title are other instances rather than duplicates, completing or canceling it leaves the repeat in place, and Things refuses when/deadline changes on it.",
      inputSchema: {
        ids: todoIds,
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
    async ({ ids, create_tags, ...rest }) => {
      if (writeParams(rest).size === 0) {
        throw new Error("At least one attribute to update is required");
      }
      await client.ensureRunning();

      // Both tag fields resolve up front. A rejection landing partway through
      // the batch loop would leave the earlier chunks already written.
      const createMissing = create_tags ?? false;
      const attributes = writeParams({
        ...rest,
        tags: rest.tags && (await client.requireTags(rest.tags, createMissing)),
        add_tags: rest.add_tags && (await client.requireTags(rest.add_tags, createMissing)),
      });

      if (ids.length === 1 && ids[0] != null && ids[0] !== "") {
        const params = new Map(attributes);
        params.set("id", ids[0]);
        return writeResult(await client.dispatch("update", params), `Updated ${ids[0]}`);
      }

      const payloadAttributes = Object.fromEntries(attributes);
      const applied: string[] = [];
      for (const [index, batch] of chunk(ids, BATCH_SIZE).entries()) {
        if (index > 0) {
          // oxlint-disable-next-line no-await-in-loop -- deliberate pacing: the Things URL scheme drops batches sent back to back.
          await client.pace(BATCH_DELAY_MS);
        }
        const params = new Map<string, string>();
        params.set("data", buildJsonPayload(batch, payloadAttributes));
        try {
          // oxlint-disable-next-line no-await-in-loop -- a failed batch names the batches already applied, which requires knowing their order.
          writeResult(await client.dispatch("json", params), `Updated ${batch.length} todos`);
        } catch (error) {
          // A batch that fails leaves the earlier ones applied. Naming them
          // keeps a retry from updating those todos a second time.
          const message = error instanceof Error ? error.message : String(error);
          throw new Error(
            applied.length > 0
              ? `${message}\nAlready updated: ${applied.join(", ")}. Retry only the remaining IDs.`
              : message,
            { cause: error },
          );
        }
        applied.push(...batch);
      }
      return textResult(`Updated ${applied.length} todos`);
    },
  );

  server.registerTool(
    "capture_inbox",
    {
      title: "Capture to inbox with Claude attribution",
      description:
        "Quick-capture one or more todos to the inbox. Each todo is tagged 'claude'; pass session_id (and directory) to append resume attribution to the notes.",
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
      await client.ensureRunning();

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
      const first = args.title ?? args.titles?.[0] ?? "(untitled)";
      const extra =
        args.titles && args.titles.length > 1 ? ` (+${args.titles.length - 1} more)` : "";
      return writeResult(await client.dispatch("add", params), `Captured "${first}"${extra}`);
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
      await client.ensureRunning();
      return jsonResult(
        await reorder(list, ids, (command, params) => client.dispatch(command, params)),
      );
    },
  );

  server.registerTool(
    "delete_todos",
    {
      title: "Delete todos",
      description:
        "Move todos to the Trash, where they stay recoverable until it is emptied. An unknown id fails the call with nothing deleted. Prefer update_todos with canceled to keep a todo in the logbook; delete only what should leave no record. No tool reads or restores the Trash: only the Things app can.",
      inputSchema: { ids: todoIds },
      annotations: { destructiveHint: true },
    },
    async ({ ids }) => {
      await client.deleteTodos(ids);
      return textResult(`Moved ${ids.length} todo${ids.length === 1 ? "" : "s"} to the Trash`);
    },
  );
}
