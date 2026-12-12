import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { runScript } from "../mcp/jxa";
import { getTodo, LISTS, listMetadata, listTodos, queryLogbook } from "./queries";
import { assertSchema } from "./schema";
import { thingsDatabase } from "./store";

const JXA_LIST_IDS = {
  inbox: "TMInboxListSource",
  today: "TMTodayListSource",
  anytime: "TMNextListSource",
  upcoming: "TMCalendarListSource",
  someday: "TMSomedayListSource",
} as const;

const ci = !(process.env.CI == null || process.env.CI === "");

const JxaList = z.object({ items: z.array(z.object({ id: z.string() })) });

describe.skipIf(ci)("live Things database", () => {
  test("has every table and column the adapter reads", () => {
    expect(() => {
      assertSchema(thingsDatabase());
    }).not.toThrow();
  });

  test.each([...LISTS])("decodes every todo in %s, with its detail", (list) => {
    for (const todo of listTodos(thingsDatabase(), list).items) {
      expect(getTodo(thingsDatabase(), todo.id).id).toBe(todo.id);
    }
  });

  test("decodes a year of logbook", () => {
    const end = new Date().toISOString();
    const start = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
    expect(queryLogbook(thingsDatabase(), start, end).count).toBeGreaterThan(0);
  });

  test.each(["projects", "areas", "tags"] as const)("decodes all %s", (type) => {
    expect(listMetadata(thingsDatabase(), type).length).toBeGreaterThan(0);
  });

  test.each([...LISTS])(
    "%s matches Things' own answer, in order",
    async (list) => {
      const jxa = JxaList.parse(await runScript("query-list.js", [JXA_LIST_IDS[list]]));
      const sqlite = listTodos(thingsDatabase(), list).items.map((todo) => todo.id);
      expect(sqlite).toEqual(jxa.items.map((todo) => todo.id));
    },
    120_000,
  );
});
