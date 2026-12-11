import { describe, expect, test } from "bun:test";
import type { Database } from "bun:sqlite";
import {
  createFixtureDatabase,
  makeArea,
  makeChecklistItem,
  makeTag,
  makeTask,
  packTime,
  type TaskFields,
  tagTask,
} from "./fixture";
import {
  findNewProjects,
  findTodos,
  getTodo,
  getTodos,
  listMetadata,
  listTodos,
  modificationTimes,
  NOTES_PREVIEW_CHARS,
  queryLogbook,
  rangeBound,
  searchTodos,
} from "./queries";
import { ThingsSchemaError } from "./schema";

/** A local calendar date `offset` days from today. */
function day(offset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function placementOf(db: Database, id: string): string {
  return getTodo(db, id).list;
}

describe("list placement", () => {
  test.each<{ name: string; task: Partial<TaskFields>; expected: string }>([
    { name: "inbox", task: { start: 0 }, expected: "inbox" },
    { name: "anytime", task: { start: 1 }, expected: "anytime" },
    { name: "someday", task: { start: 2 }, expected: "someday" },
    { name: "scheduled for today", task: { start: 2, startDate: day(0) }, expected: "today" },
    { name: "scheduled date passed", task: { start: 2, startDate: day(-3) }, expected: "today" },
    { name: "anytime with today's date", task: { start: 1, startDate: day(0) }, expected: "today" },
    { name: "scheduled later", task: { start: 2, startDate: day(2) }, expected: "upcoming" },
    { name: "completed", task: { status: 3, startDate: day(0) }, expected: "logbook" },
    { name: "canceled", task: { status: 2 }, expected: "logbook" },
    { name: "trashed", task: { trashed: 1, start: 0 }, expected: "trash" },
  ])("$name todo lands in $expected", ({ task, expected }) => {
    const db = createFixtureDatabase();
    makeTask(db, { uuid: "todo", ...task });
    expect(placementOf(db, "todo")).toBe(expected);
  });

  test("a todo in a someday project is someday, not anytime", () => {
    const db = createFixtureDatabase();
    makeTask(db, { uuid: "project", type: 1, start: 2 });
    makeTask(db, { uuid: "todo", start: 1, project: "project" });
    expect(placementOf(db, "todo")).toBe("someday");
  });

  test("a todo under a trashed heading is in the trash", () => {
    const db = createFixtureDatabase();
    makeTask(db, { uuid: "project", type: 1 });
    makeTask(db, { uuid: "heading", type: 2, project: "project", trashed: 1 });
    makeTask(db, { uuid: "todo", heading: "heading" });
    expect(placementOf(db, "todo")).toBe("trash");
  });

  test("repeating templates are never listed", () => {
    const db = createFixtureDatabase();
    makeTask(db, { uuid: "template", start: 1, rt1_recurrenceRule: "rule" });
    makeTask(db, { uuid: "instance", start: 1, rt1_repeatingTemplate: "template" });
    expect(listTodos(db, "anytime").items.map((todo) => todo.id)).toEqual(["instance"]);
    expect(getTodo(db, "instance").repeating).toBe(true);
  });
});

test("listTodos orders Today by todayIndex and reports truncation", () => {
  const db = createFixtureDatabase();
  makeTask(db, { uuid: "b", startDate: day(0), todayIndex: 2 });
  makeTask(db, { uuid: "a", startDate: day(0), todayIndex: 1 });
  makeTask(db, { uuid: "c", startDate: day(0), todayIndex: 3 });
  const page = listTodos(db, "today", 2);
  expect(page.items.map((todo) => todo.id)).toEqual(["a", "b"]);
  expect(page.truncatedByLimit).toBe(true);
  expect(page.count).toBe(2);
});

describe("todo shape", () => {
  function populated(): Database {
    const db = createFixtureDatabase();
    makeArea(db, "area", "Home");
    makeTask(db, { uuid: "project", type: 1, title: "Renovate", area: "area" });
    makeTask(db, { uuid: "heading", type: 2, title: "Kitchen", project: "project" });
    makeTask(db, {
      uuid: "todo",
      title: "Pick tiles",
      notes: "x".repeat(NOTES_PREVIEW_CHARS + 5),
      heading: "heading",
      start: 2,
      startDate: "2030-01-02",
      startBucket: 1,
      reminderTime: packTime(16, 30),
      deadline: "2030-01-05",
      creationDate: 1_700_000_000,
      userModificationDate: 1_700_000_100,
    });
    makeTag(db, "tag-b", "errand");
    makeTag(db, "tag-a", "budget");
    tagTask(db, "todo", "tag-b");
    tagTask(db, "todo", "tag-a");
    makeChecklistItem(db, "todo", "item-2", "Second", 0, 1);
    makeChecklistItem(db, "todo", "item-1", "First", 3, 0);
    return db;
  }

  test("list reads carry placement, ids, and a notes preview", () => {
    expect(listTodos(populated(), "upcoming").items).toMatchInlineSnapshot(`
      [
        {
          "area": "Home",
          "areaId": "area",
          "checklist": "1/2 done",
          "created": "2023-11-14T22:13:20.000Z",
          "deadline": "2030-01-05",
          "evening": true,
          "hasMoreNotes": true,
          "heading": "Kitchen",
          "headingId": "heading",
          "id": "todo",
          "list": "upcoming",
          "modified": "2023-11-14T22:15:00.000Z",
          "notesPreview": "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
          "project": "Renovate",
          "projectId": "project",
          "reminder": "16:30",
          "status": "open",
          "tags": [
            "budget",
            "errand",
          ],
          "title": "Pick tiles",
          "when": "2030-01-02",
        },
      ]
    `);
  });

  test("getTodo returns full notes and checklist items in order", () => {
    const todo = getTodo(populated(), "todo");
    expect(todo.notes).toHaveLength(NOTES_PREVIEW_CHARS + 5);
    expect(todo.notesPreview).toBeUndefined();
    expect(todo.checklistItems).toEqual([
      { id: "item-1", title: "First", status: "completed" },
      { id: "item-2", title: "Second", status: "open" },
    ]);
  });

  test("getTodos keeps the requested order and skips unknown ids", () => {
    const db = populated();
    makeTask(db, { uuid: "other" });
    expect(getTodos(db, ["other", "missing", "todo"]).map((todo) => todo.id)).toEqual([
      "other",
      "todo",
    ]);
  });

  test("getTodo marks a trashed todo", () => {
    const db = createFixtureDatabase();
    makeTask(db, { uuid: "todo", trashed: 1 });
    expect(getTodo(db, "todo").trashed).toBe(true);
  });

  test("getTodo throws on an unknown id", () => {
    expect(() => getTodo(createFixtureDatabase(), "nope")).toThrow("Todo not found: nope");
  });
});

describe("decoding rejects unknown codes", () => {
  test.each<{ name: string; task: Partial<TaskFields> }>([
    { name: "status", task: { status: 1 } },
    { name: "start", task: { start: 5 } },
  ])("an unseen $name code", ({ task }) => {
    const db = createFixtureDatabase();
    makeTask(db, { uuid: "todo", ...task });
    expect(() => getTodo(db, "todo")).toThrow(ThingsSchemaError);
  });
});

describe("findTodos", () => {
  function populated(): Database {
    const db = createFixtureDatabase();
    makeArea(db, "area", "Work");
    makeTask(db, { uuid: "project", type: 1, title: "Launch", area: "area" });
    makeTask(db, { uuid: "heading", type: 2, project: "project" });
    makeTask(db, { uuid: "in-project", project: "project" });
    makeTask(db, { uuid: "under-heading", heading: "heading" });
    makeTask(db, { uuid: "in-area", area: "area" });
    makeTask(db, { uuid: "done", area: "area", status: 3 });
    makeTag(db, "tag", "Urgent");
    tagTask(db, "in-area", "tag");
    tagTask(db, "done", "tag");
    return db;
  }

  test.each<{
    name: string;
    by: "tag" | "project" | "area";
    value: string;
    logbook: boolean;
    expected: string[];
  }>([
    {
      name: "project includes headings",
      by: "project",
      value: "launch",
      logbook: false,
      expected: ["in-project", "under-heading"],
    },
    {
      name: "area excludes project todos",
      by: "area",
      value: "WORK",
      logbook: false,
      expected: ["in-area"],
    },
    {
      name: "tag skips the logbook",
      by: "tag",
      value: "urgent",
      logbook: false,
      expected: ["in-area"],
    },
    {
      name: "tag with the logbook",
      by: "tag",
      value: "urgent",
      logbook: true,
      expected: ["in-area", "done"],
    },
  ])("$name", ({ by, value, logbook, expected }) => {
    const ids = findTodos(populated(), by, value, { includeLogbook: logbook }).items.map(
      (todo) => todo.id,
    );
    expect(ids.toSorted()).toEqual(expected.toSorted());
  });

  test("an unknown name throws", () => {
    expect(() => findTodos(populated(), "tag", "nope")).toThrow("Tag not found: nope");
  });
});

describe("searchTodos", () => {
  function populated(): Database {
    const db = createFixtureDatabase();
    makeTask(db, { uuid: "title", title: "Call the Dentist", userModificationDate: 3 });
    makeTask(db, { uuid: "notes", title: "Other", notes: "dentist at 3", userModificationDate: 2 });
    makeTask(db, { uuid: "literal", title: "50% off_sale" });
    makeTask(db, { uuid: "done", title: "dentist again", status: 3, userModificationDate: 1 });
    return db;
  }

  test.each<{
    name: string;
    text: string;
    field?: "title" | "notes" | "both";
    logbook?: boolean;
    expected: string[];
  }>([
    { name: "case-insensitive over both fields", text: "DENTIST", expected: ["title", "notes"] },
    { name: "title only", text: "dentist", field: "title", expected: ["title"] },
    { name: "notes only", text: "dentist", field: "notes", expected: ["notes"] },
    {
      name: "with the logbook",
      text: "dentist",
      logbook: true,
      expected: ["title", "notes", "done"],
    },
    { name: "wildcards match literally", text: "% off_", expected: ["literal"] },
    { name: "a bare percent matches nothing else", text: "%x", expected: [] },
  ])("$name", ({ text, field, logbook, expected }) => {
    const ids = searchTodos(populated(), text, { field, includeLogbook: logbook }).items.map(
      (todo) => todo.id,
    );
    expect(ids).toEqual(expected);
  });
});

describe("queryLogbook", () => {
  const evening = rangeBound("2026-07-31", "start") + 22 * 3600;

  function populated(): Database {
    const db = createFixtureDatabase();
    makeTask(db, { uuid: "late", status: 3, stopDate: evening, notes: "shipped v2" });
    makeTask(db, { uuid: "early", status: 2, stopDate: evening - 86_400 * 2 });
    makeTask(db, { uuid: "after", status: 3, stopDate: evening + 86_400 });
    makeTask(db, { uuid: "open", stopDate: evening });
    return db;
  }

  test("a date-only end covers that whole day, newest first", () => {
    const ids = queryLogbook(populated(), "2026-07-29", "2026-07-31").items.map((todo) => todo.id);
    expect(ids).toEqual(["late", "early"]);
  });

  test("notesContains filters and returns the notes", () => {
    const items = queryLogbook(populated(), "2026-07-01", "2026-08-31", {
      notesContains: "v2",
    }).items;
    expect(items.map((todo) => [todo.id, todo.notes])).toEqual([["late", "shipped v2"]]);
  });

  test("rangeBound rejects a non-date", () => {
    expect(() => rangeBound("yesterday", "start")).toThrow("Not an ISO 8601 date");
  });
});

describe("metadata", () => {
  function populated(): Database {
    const db = createFixtureDatabase();
    makeArea(db, "area", "Home");
    makeTask(db, { uuid: "project", type: 1, title: "Garden", area: "area" });
    makeTask(db, { uuid: "done-project", type: 1, title: "Old", status: 3 });
    makeTask(db, { uuid: "a", project: "project" });
    makeTask(db, { uuid: "b", project: "project", status: 3 });
    makeTask(db, { uuid: "c", area: "area" });
    makeTag(db, "parent", "Places");
    makeTag(db, "child", "Store", "parent");
    return db;
  }

  test.each<{ type: "projects" | "areas" | "tags" }>([
    { type: "projects" },
    { type: "areas" },
    { type: "tags" },
  ])("$type", ({ type }) => {
    expect(listMetadata(populated(), type)).toMatchSnapshot();
  });

  test("findNewProjects matches the title created since a time", () => {
    const db = createFixtureDatabase();
    makeTask(db, { uuid: "old", type: 1, title: "Trip", creationDate: 100 });
    makeTask(db, { uuid: "new", type: 1, title: "Trip", creationDate: 200 });
    expect(findNewProjects(db, "Trip", 150).map((project) => project.id)).toEqual(["new"]);
  });
});

test("modificationTimes maps present ids", () => {
  const db = createFixtureDatabase();
  makeTask(db, { uuid: "a", userModificationDate: 42 });
  expect([...modificationTimes(db, ["a", "missing"])]).toEqual([["a", 42]]);
});
