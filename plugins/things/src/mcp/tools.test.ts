import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { buildAttribution } from "../../scripts/inbox";
import { createFixtureDatabase, makeTask } from "../db/fixture";
import {
  ATTRIBUTES,
  chunk,
  limitItems,
  registerTools,
  scheduleWithReminder,
  type ThingsClient,
  TruncatedPayload,
  validateCaptureTitles,
  validateNonBlank,
  writeParams,
} from "./tools";

describe("chunk", () => {
  test.each<[string, number[], number, number[][]]>([
    [
      "splits evenly",
      [1, 2, 3, 4],
      2,
      [
        [1, 2],
        [3, 4],
      ],
    ],
    ["keeps remainder", [1, 2, 3], 2, [[1, 2], [3]]],
    ["single chunk when under size", [1, 2], 250, [[1, 2]]],
    ["empty input", [], 2, []],
  ])("%s", (_name, items, size, expected) => {
    expect(chunk(items, size)).toEqual(expected);
  });
});

describe("writeParams", () => {
  test("maps tool args to URL scheme params", () => {
    expect(
      Object.fromEntries(
        writeParams({
          title: "New title",
          append_notes: "more",
          when: "today",
          tags: ["a", "b"],
          add_tags: ["c"],
          checklist_items: ["one", "two"],
          todos: ["first", "second"],
          list_id: "PID",
          completed: true,
          canceled: false,
        }),
      ),
    ).toEqual({
      title: "New title",
      "append-notes": "more",
      when: "today",
      tags: "a,b",
      "add-tags": "c",
      "checklist-items": "one\ntwo",
      "to-dos": "first\nsecond",
      "list-id": "PID",
      completed: "true",
      canceled: "false",
    });
  });

  test("omits undefined fields", () => {
    expect(writeParams({ title: undefined })).toEqual(new Map());
  });

  // A tool hands its whole argument object over, including fields that steer the handler.
  test("ignores arguments that are not attributes", () => {
    const args = { title: "Buy milk", create_tags: true, session_id: "abc" };
    expect(writeParams({ ...args })).toEqual(new Map([["title", "Buy milk"]]));
  });
});

describe("validateCaptureTitles", () => {
  test.each<[string, string | undefined, string[] | undefined]>([
    ["title only", "one", undefined],
    ["titles only", undefined, ["one", "two"]],
  ])("accepts %s", (_name, title, titles) => {
    expect(() => {
      validateCaptureTitles(title, titles);
    }).not.toThrow();
  });

  test.each<[string, string | undefined, string[] | undefined, string]>([
    ["both title and titles", "one", ["two"], "not both"],
    ["title with empty titles", "one", [], "not both"],
    ["neither", undefined, undefined, "title or titles is required"],
    ["empty title only", "", undefined, "title or titles is required"],
    ["empty titles only", undefined, [], "title or titles is required"],
    ["whitespace title only", "  ", undefined, "title or titles is required"],
    ["a blank entry among titles", undefined, ["one", ""], "titles[1] must be a non-empty string"],
  ])("rejects %s", (_name, title, titles, message) => {
    expect(() => {
      validateCaptureTitles(title, titles);
    }).toThrow(message);
  });
});

describe("validateNonBlank", () => {
  test("accepts non-empty values", () => {
    expect(() => {
      validateNonBlank(["abc", "def"], "ids");
    }).not.toThrow();
  });

  test.each<[string, string[], string, string]>([
    ["empty string", ["abc", ""], "ids", 'ids[1] must be a non-empty string, got ""'],
    ["whitespace only", ["  "], "ids", 'ids[0] must be a non-empty string, got "  "'],
    ["names the field", [""], "titles", 'titles[0] must be a non-empty string, got ""'],
  ])("rejects %s", (_name, values, field, message) => {
    expect(() => {
      validateNonBlank(values, field);
    }).toThrow(message);
  });
});

describe("limitItems", () => {
  /** One todo-sized record, padded so a few hundred of them exceed the budget. */
  function todo(index: number) {
    return { id: `id-${index}`, name: `Todo ${index}`, notes: "x".repeat(200) };
  }

  const oversized = Array.from({ length: 400 }, (_, index) => todo(index));

  const guidance = "Pass a limit.";

  test("returns a small array untouched", () => {
    const items = [todo(0), todo(1)];
    expect(limitItems(items, guidance)).toBe(items);
  });

  test("returns a small object payload untouched", () => {
    const payload = { count: 1, items: [todo(0)] };
    expect(limitItems(payload, guidance)).toBe(payload);
  });

  test("passes through a payload with no item list", () => {
    expect(limitItems({ error: "nope" }, guidance)).toEqual({ error: "nope" });
  });

  test("drops items from the end of an oversized array", () => {
    const limited = TruncatedPayload.parse(limitItems(oversized, guidance));

    expect(limited.truncated).toBe(true);
    expect(limited.total).toBe(400);
    expect(limited.returned).toBeLessThan(400);
    expect(limited.items).toEqual(oversized.slice(0, limited.returned));
    expect(limited.note).toBe(
      `${400 - limited.returned} of 400 items omitted to fit the response budget. ${guidance}`,
    );
  });

  test("keeps the other fields of an oversized object payload", () => {
    const limited = TruncatedPayload.extend({ count: z.number() }).parse(
      limitItems({ count: 400, items: oversized }, guidance),
    );

    expect(limited.count).toBe(400);
    expect(limited.truncated).toBe(true);
    expect(limited.total).toBe(400);
  });

  // Serialized size is what decides whether the framed JSON-RPC line fits a
  // proxy's 64KB read buffer.
  test.each<[string, unknown]>([
    ["array", oversized],
    ["object payload", { count: 400, items: oversized }],
  ])("holds %s under the budget", (_name, payload) => {
    expect(JSON.stringify(limitItems(payload, guidance)).length).toBeLessThanOrEqual(32_768);
  });
});

describe("scheduleWithReminder", () => {
  test.each<{ name: string; when?: string; fallback?: string | null; expected?: string }>([
    { name: "no reminder keeps when", when: "tomorrow", expected: "tomorrow" },
    { name: "no reminder and no when", expected: undefined },
  ])("$name", ({ when, fallback, expected }) => {
    expect(scheduleWithReminder(when, undefined, fallback)).toBe(expected);
  });

  test.each<{ name: string; when?: string; fallback?: string | null; expected: string }>([
    { name: "joins when and time", when: "today", expected: "today@16:00" },
    {
      name: "falls back to the current date",
      fallback: "2026-07-31",
      expected: "2026-07-31@16:00",
    },
    {
      name: "when beats the fallback",
      when: "tomorrow",
      fallback: "2026-07-31",
      expected: "tomorrow@16:00",
    },
  ])("$name", ({ when, fallback, expected }) => {
    expect(scheduleWithReminder(when, "16:00", fallback)).toBe(expected);
  });

  test.each<{ name: string; when?: string; fallback?: string | null; message: string }>([
    { name: "no date at all", fallback: null, message: "A reminder needs a date" },
    { name: "someday", when: "someday", message: "A reminder needs a date" },
    { name: "a time already in when", when: "today@9:00", message: "not both" },
  ])("rejects $name", ({ when, fallback, message }) => {
    expect(() => scheduleWithReminder(when, "16:00", fallback)).toThrow(message);
  });
});

const NOW = 1_800_000_000;

/**
 * Applies a URL's change to an in-memory copy of Things' database, as Things
 * would some moments later.
 */
type Simulator = (db: Database, command: string, params: Map<string, string>) => void;

let created = 0;

function insertTodo(db: Database, title: string): void {
  created += 1;
  makeTask(db, {
    uuid: `NEW${created}`,
    title,
    start: 0,
    creationDate: NOW + 0.5,
    userModificationDate: NOW + 0.5,
  });
}

let modified = 0;

function touch(db: Database, id: string): void {
  modified += 1;
  db.query("update TMTask set userModificationDate = $at where uuid = $id").run({
    $at: NOW + modified,
    $id: id,
  });
}

const JsonItem = z.looseObject({
  type: z.string(),
  id: z.string().optional(),
  attributes: z.looseObject({ title: z.string().optional() }),
});

const applyLikeThings: Simulator = (db, command, params) => {
  switch (command) {
    case "add":
      for (const title of (params.get("titles") ?? params.get("title") ?? "").split("\n"))
        insertTodo(db, title);
      return;
    case "add-project":
      makeTask(db, {
        uuid: "NEWPROJECT",
        type: 1,
        title: params.get("title") ?? "",
        creationDate: NOW + 0.5,
      });
      return;
    case "update":
    case "update-project":
      touch(db, params.get("id") ?? "");
      return;
    case "json":
      for (const item of z.array(JsonItem).parse(JSON.parse(params.get("data") ?? "[]"))) {
        if (item.type === "project") {
          makeTask(db, {
            uuid: "NEWPROJECT",
            type: 1,
            title: item.attributes.title ?? "",
            creationDate: NOW + 0.5,
          });
        } else if (item.id !== undefined) {
          touch(db, item.id);
        }
      }
  }
};

/** Leaves the database unchanged, as Things does with a no-op update. */
const ignore: Simulator = () => undefined;

function fakeClient(simulate: Simulator = applyLikeThings) {
  const db = createFixtureDatabase();
  makeTask(db, { uuid: "T1", title: "First", start: 2, startDate: "2099-07-31" });
  makeTask(db, { uuid: "T2", title: "Second" });
  makeTask(db, { uuid: "PID", type: 1, title: "Errands" });

  const calls = {
    sent: [] as { command: string; params: Record<string, string> }[],
    tags: [] as { requested: string[]; createMissing: boolean }[],
    slept: [] as number[],
    deleted: [] as string[][],
  };
  const client: ThingsClient = {
    read: (query) => query(db),
    send: (command, params) => {
      calls.sent.push({ command, params: Object.fromEntries(params) });
      simulate(db, command, params);
      return Promise.resolve();
    },
    // Lowercases like the real requirer, which folds case against Things'
    // tag list.
    requireTags: (requested, createMissing) => {
      calls.tags.push({ requested, createMissing });
      return Promise.resolve(requested.map((tag) => tag.toLowerCase()));
    },
    sleep: (ms) => {
      calls.slept.push(ms);
      return Promise.resolve();
    },
    now: () => NOW,
    deleteTodos: (ids) => {
      calls.deleted.push(ids);
      for (const id of ids)
        db.query("update TMTask set trashed = 1 where uuid = $id").run({ $id: id });
      return Promise.resolve();
    },
  };
  return { calls, client, db };
}

const ToolResult = z.looseObject({
  isError: z.boolean().optional(),
  content: z.array(z.looseObject({ text: z.string() })).optional(),
});

const ToolList = z.looseObject({
  tools: z.array(
    z.looseObject({
      name: z.string(),
      inputSchema: z.looseObject({ properties: z.record(z.string(), z.unknown()).optional() }),
    }),
  ),
});

const WRITE_TOOLS = new Set([
  "add_todo",
  "add_project",
  "update_project",
  "update_todos",
  "capture_inbox",
]);

/** Arguments a write tool reads itself rather than passing to `writeParams`. */
const STEERING_ARGUMENTS = new Set([
  "id",
  "ids",
  "create_tags",
  "session_id",
  "directory",
  "headings",
  "reminder",
]);

async function connect(client: ThingsClient): Promise<Client> {
  const server = new McpServer({ name: "things.test", version: "0" });
  registerTools(server, client);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const mcp = new Client({ name: "tools.test", version: "0" });
  await Promise.all([mcp.connect(clientTransport), server.connect(serverTransport)]);
  return mcp;
}

async function call(mcp: Client, name: string, args: Record<string, unknown>) {
  const result = ToolResult.parse(await mcp.callTool({ name, arguments: args }));
  const text = result.content?.[0]?.text ?? "";
  if (result.isError === true) return { isError: true, text, body: null };
  return { isError: false, text, body: z.looseObject({}).parse(JSON.parse(text)) };
}

interface WriteCase {
  tool: string;
  arguments: Record<string, unknown>;
  command: string;
  params: Record<string, string>;
  tags: { requested: string[]; createMissing: boolean }[];
}

describe("write tools", () => {
  test.each<[string, WriteCase]>([
    [
      "add_todo",
      {
        tool: "add_todo",
        arguments: {
          title: "Buy milk",
          notes: "whole",
          when: "today",
          reminder: "16:00",
          deadline: "2026-09-30",
          tags: ["Bug"],
          checklist_items: ["one", "two"],
          list: "Errands",
          list_id: "PID",
          heading: "Groceries",
          heading_id: "HID",
        },
        command: "add",
        params: {
          title: "Buy milk",
          notes: "whole",
          when: "today@16:00",
          deadline: "2026-09-30",
          tags: "bug",
          "checklist-items": "one\ntwo",
          list: "Errands",
          "list-id": "PID",
          heading: "Groceries",
          "heading-id": "HID",
        },
        tags: [{ requested: ["Bug"], createMissing: false }],
      },
    ],
    [
      "add_project",
      {
        tool: "add_project",
        arguments: {
          title: "Move house",
          notes: "before October",
          when: "anytime",
          deadline: "2026-10-31",
          area: "Home",
          area_id: "AID",
          tags: ["Bug"],
          create_tags: true,
          todos: ["pack", "hire movers"],
        },
        command: "add-project",
        params: {
          title: "Move house",
          notes: "before October",
          when: "anytime",
          deadline: "2026-10-31",
          area: "Home",
          "area-id": "AID",
          tags: "bug",
          "to-dos": "pack\nhire movers",
        },
        tags: [{ requested: ["Bug"], createMissing: true }],
      },
    ],
    [
      "update_project",
      {
        tool: "update_project",
        arguments: {
          id: "PID",
          title: "Move house",
          prepend_notes: "top",
          append_notes: "bottom",
          area: "Home",
          area_id: "AID",
          add_tags: ["Bug"],
          completed: true,
        },
        command: "update-project",
        params: {
          id: "PID",
          title: "Move house",
          "prepend-notes": "top",
          "append-notes": "bottom",
          area: "Home",
          "area-id": "AID",
          "add-tags": "bug",
          completed: "true",
        },
        tags: [{ requested: ["Bug"], createMissing: false }],
      },
    ],
    [
      "update_todos",
      {
        tool: "update_todos",
        arguments: {
          ids: ["T1"],
          when: "evening",
          tags: ["Bug"],
          checklist_items: ["one"],
          prepend_checklist_items: ["first"],
          append_checklist_items: ["last"],
          list: "Errands",
          list_id: "PID",
          heading: "Packing",
          heading_id: "HID",
          canceled: false,
        },
        command: "update",
        params: {
          id: "T1",
          when: "evening",
          tags: "bug",
          "checklist-items": "one",
          "prepend-checklist-items": "first",
          "append-checklist-items": "last",
          list: "Errands",
          "list-id": "PID",
          heading: "Packing",
          "heading-id": "HID",
          canceled: "false",
        },
        tags: [{ requested: ["Bug"], createMissing: false }],
      },
    ],
    [
      "capture_inbox",
      {
        tool: "capture_inbox",
        arguments: {
          titles: ["Follow up", "Reply"],
          notes: "context",
          tags: ["Bug"],
          checklist_items: ["one"],
        },
        command: "add",
        params: {
          titles: "Follow up\nReply",
          notes: "context",
          tags: "claude,bug",
          "checklist-items": "one",
        },
        tags: [{ requested: ["claude", "Bug"], createMissing: false }],
      },
    ],
  ])("%s builds its params and confirms", async (_name, expected) => {
    const { calls, client } = fakeClient();
    const mcp = await connect(client);

    const result = await call(mcp, expected.tool, expected.arguments);

    expect(result.text).not.toContain('"isError"');
    expect(result.body?.confirmed).toBe(true);
    expect(calls.sent).toEqual([{ command: expected.command, params: expected.params }]);
    expect(calls.tags).toEqual(expected.tags);
    await mcp.close();
  });

  test("add_todo returns the stored todo and its link", async () => {
    const { client } = fakeClient();
    const mcp = await connect(client);

    const { body } = await call(mcp, "add_todo", { title: "Buy milk" });

    expect(body).toMatchObject({
      confirmed: true,
      todo: { title: "Buy milk", list: "inbox", status: "open" },
    });
    expect(body?.link).toMatch(/^things:\/\/\/show\?id=NEW\d+$/);
    await mcp.close();
  });

  test("add_todo ignores a same-titled todo that already existed", async () => {
    const { client } = fakeClient(ignore);
    const mcp = await connect(client);

    const { body } = await call(mcp, "add_todo", { title: "First" });

    expect(body?.confirmed).toBe(false);
    expect(body?.note).toContain("retry can create a duplicate");
    await mcp.close();
  });

  test("capture_inbox returns every captured todo", async () => {
    const { client } = fakeClient();
    const mcp = await connect(client);

    const { body } = await call(mcp, "capture_inbox", { titles: ["One", "Two"] });

    expect(body?.confirmed).toBe(true);
    expect(
      z
        .array(z.looseObject({ title: z.string() }))
        .parse(body?.items)
        .map((todo) => todo.title),
    ).toEqual(["One", "Two"]);
    await mcp.close();
  });

  test("appends session attribution to a capture's notes", async () => {
    const { calls, client } = fakeClient();
    const mcp = await connect(client);

    await call(mcp, "capture_inbox", {
      title: "Follow up",
      notes: "context",
      session_id: "S1",
      directory: "/tmp/repo",
    });

    expect(calls.sent[0]?.params.notes).toBe(`context\n\n${buildAttribution("S1", "/tmp/repo")}`);
    await mcp.close();
  });

  test("a reminder without when keeps the todo's own date", async () => {
    const { calls, client } = fakeClient();
    const mcp = await connect(client);

    await call(mcp, "update_todos", { ids: ["T1"], reminder: "9:30" });

    expect(calls.sent[0]?.params).toEqual({ id: "T1", when: "2099-07-31@9:30" });
    await mcp.close();
  });

  test("a reminder on a todo with no date fails before sending", async () => {
    const { calls, client } = fakeClient();
    const mcp = await connect(client);

    const result = await call(mcp, "update_todos", { ids: ["T2"], reminder: "9:30" });

    expect(result.isError).toBe(true);
    expect(result.text).toContain("A reminder needs a date");
    expect(calls.sent).toEqual([]);
    await mcp.close();
  });

  test("an unknown id fails the update with nothing sent", async () => {
    const { calls, client } = fakeClient();
    const mcp = await connect(client);

    const result = await call(mcp, "update_todos", { ids: ["T1", "NOPE"], completed: true });

    expect(result.isError).toBe(true);
    expect(result.text).toContain("Todo not found: NOPE");
    expect(calls.sent).toEqual([]);
    await mcp.close();
  });

  test("an update that never lands is reported unconfirmed with the stored state", async () => {
    const { client } = fakeClient(ignore);
    const mcp = await connect(client);

    const { body } = await call(mcp, "update_todos", { ids: ["T1", "T2"], completed: true });

    expect(body).toMatchObject({
      confirmed: false,
      unconfirmed: ["T1", "T2"],
      items: [{ id: "T1" }, { id: "T2" }],
    });
    await mcp.close();
  });

  test("paces update_todos past the batch size", async () => {
    const { calls, client, db } = fakeClient();
    const ids = Array.from({ length: 251 }, (_, index) => `B${index}`);
    for (const id of ids) makeTask(db, { uuid: id });
    const mcp = await connect(client);

    const { body } = await call(mcp, "update_todos", { ids, when: "today" });

    expect(calls.sent.map((sent) => sent.command)).toEqual(["json", "json"]);
    expect(calls.slept[0]).toBe(10_000);
    expect(z.array(z.unknown()).parse(JSON.parse(calls.sent[0]?.params.data ?? ""))).toHaveLength(
      250,
    );
    expect(body?.confirmed).toBe(true);
    await mcp.close();
  });

  test("creates a project with headings through the JSON command", async () => {
    const { calls, client } = fakeClient();
    const mcp = await connect(client);

    const { body } = await call(mcp, "add_project", {
      title: "Move house",
      area_id: "AID",
      tags: ["Bug"],
      todos: ["decide date"],
      headings: [{ title: "Packing", todos: ["boxes", "tape"] }, { title: "Utilities" }],
    });

    expect(calls.sent.map((sent) => sent.command)).toEqual(["json"]);
    expect(JSON.parse(calls.sent[0]?.params.data ?? "")).toEqual([
      {
        type: "project",
        attributes: {
          title: "Move house",
          "area-id": "AID",
          tags: ["bug"],
          items: [
            { type: "to-do", attributes: { title: "decide date" } },
            { type: "heading", attributes: { title: "Packing" } },
            { type: "to-do", attributes: { title: "boxes" } },
            { type: "to-do", attributes: { title: "tape" } },
            { type: "heading", attributes: { title: "Utilities" } },
          ],
        },
      },
    ]);
    expect(body).toMatchObject({
      confirmed: true,
      project: { id: "NEWPROJECT", title: "Move house" },
    });
    await mcp.close();
  });

  test("carries a heading move into a batched update", async () => {
    const { calls, client } = fakeClient();
    const mcp = await connect(client);

    await call(mcp, "update_todos", { ids: ["T1", "T2"], list_id: "PID", heading: "Packing" });

    expect(JSON.parse(calls.sent[0]?.params.data ?? "")).toEqual([
      {
        type: "to-do",
        operation: "update",
        id: "T1",
        attributes: { "list-id": "PID", heading: "Packing" },
      },
      {
        type: "to-do",
        operation: "update",
        id: "T2",
        attributes: { "list-id": "PID", heading: "Packing" },
      },
    ]);
    await mcp.close();
  });

  test("reorder_todos sends its second step only after the first lands", async () => {
    const { calls, client } = fakeClient();
    const mcp = await connect(client);

    const { body } = await call(mcp, "reorder_todos", { ids: ["T1", "T2"], list: "today" });

    expect(calls.sent.map((sent) => sent.command)).toEqual(["json", "json"]);
    expect(body?.confirmed).toBe(true);
    await mcp.close();
  });

  test("reorder_todos stops when a step never lands", async () => {
    const { calls, client } = fakeClient(ignore);
    const mcp = await connect(client);

    const result = await call(mcp, "reorder_todos", { ids: ["T1"], list: "today" });

    expect(result.isError).toBe(true);
    expect(result.text).toContain("the next step was not sent");
    expect(calls.sent).toHaveLength(1);
    await mcp.close();
  });

  test("deletes todos through Apple Events and returns their trashed state", async () => {
    const { calls, client } = fakeClient();
    const mcp = await connect(client);

    const { body } = await call(mcp, "delete_todos", { ids: ["T1", "T2"] });

    expect(body).toEqual({
      confirmed: true,
      items: [
        { id: "T1", title: "First", trashed: true },
        { id: "T2", title: "Second", trashed: true },
      ],
    });
    expect(calls.deleted).toEqual([["T1", "T2"]]);
    expect(calls.sent).toEqual([]);
    await mcp.close();
  });

  test("rejects an update naming no attribute", async () => {
    const { calls, client } = fakeClient();
    const mcp = await connect(client);

    const result = await call(mcp, "update_todos", { ids: ["T1"] });

    expect(result.isError).toBe(true);
    expect(result.text).toContain("At least one attribute to update is required");
    expect(calls.sent).toEqual([]);
    await mcp.close();
  });

  test("every advertised write argument names an attribute", async () => {
    const { client } = fakeClient();
    const mcp = await connect(client);

    const { tools } = ToolList.parse(await mcp.listTools());
    const unmapped = tools
      .filter((tool) => WRITE_TOOLS.has(tool.name))
      .flatMap((tool) =>
        Object.keys(tool.inputSchema.properties ?? {})
          .filter((name) => !(name in ATTRIBUTES) && !STEERING_ARGUMENTS.has(name))
          .map((name) => `${tool.name}.${name}`),
      );

    expect(unmapped).toEqual([]);
    await mcp.close();
  });
});

describe("read tools", () => {
  test.each<{ tool: string; args: Record<string, unknown>; ids: string[] }>([
    { tool: "list_todos", args: { list: "anytime" }, ids: ["T2"] },
    { tool: "list_todos", args: { list: "upcoming" }, ids: ["T1"] },
    { tool: "search_todos", args: { text: "SEC" }, ids: ["T2"] },
  ])("$tool $args serves from the database", async ({ tool, args, ids }) => {
    const { calls, client } = fakeClient();
    const mcp = await connect(client);

    const { body } = await call(mcp, tool, args);

    expect(
      z
        .array(z.looseObject({ id: z.string() }))
        .parse(body?.items)
        .map((todo) => todo.id),
    ).toEqual(ids);
    expect(calls.sent).toEqual([]);
    await mcp.close();
  });
});
