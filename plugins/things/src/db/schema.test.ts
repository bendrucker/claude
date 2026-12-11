import { describe, expect, test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { createFixtureDatabase, packTime } from "./fixture";
import {
  assertSchema,
  decodeDate,
  decodeTime,
  encodeDate,
  findDatabase,
  REQUIRED_SCHEMA,
  ThingsSchemaError,
} from "./schema";

describe("packed dates", () => {
  test("decode inverts encode for every calendar date", () => {
    hegel.test((tc) => {
      const day = tc.draw(gs.integers({ minValue: 0, maxValue: 365 * 200 }));
      const iso = new Date(Date.UTC(1950, 0, 1) + day * 86_400_000).toISOString().slice(0, 10);
      expect(decodeDate(encodeDate(iso))).toBe(iso);
    });
  });

  test.each<{ name: string; iso: string; packed: number }>([
    {
      name: "a date Things wrote",
      iso: "2024-03-15",
      packed: (2024 << 16) | (3 << 12) | (15 << 7),
    },
    {
      name: "the last day of a year",
      iso: "2025-12-31",
      packed: (2025 << 16) | (12 << 12) | (31 << 7),
    },
  ])("$name", ({ iso, packed }) => {
    expect(encodeDate(iso)).toBe(packed);
    expect(decodeDate(packed)).toBe(iso);
  });

  test.each<{ name: string; packed: number | null }>([
    { name: "null", packed: null },
    { name: "zero", packed: 0 },
  ])("an absent date ($name) decodes to null", ({ packed }) => {
    expect(decodeDate(packed)).toBeNull();
  });

  test("a value with no calendar date fails loudly", () => {
    expect(() => decodeDate((2026 << 16) | (2 << 12) | (30 << 7))).toThrow(ThingsSchemaError);
  });
});

describe("reminder times", () => {
  test.each<{ name: string; hour: number; minute: number; expected: string }>([
    { name: "afternoon", hour: 16, minute: 0, expected: "16:00" },
    { name: "morning with minutes", hour: 7, minute: 5, expected: "07:05" },
    { name: "last minute of the day", hour: 23, minute: 59, expected: "23:59" },
  ])("$name", ({ hour, minute, expected }) => {
    expect(decodeTime(packTime(hour, minute))).toBe(expected);
  });

  test("an hour past 23 fails loudly", () => {
    expect(() => decodeTime(packTime(25, 0))).toThrow(ThingsSchemaError);
  });
});

describe("assertSchema", () => {
  test("accepts the required shape", () => {
    expect(() => {
      assertSchema(createFixtureDatabase());
    }).not.toThrow();
  });

  test("names every missing table and column", () => {
    const { TMChecklistItem: _checklist, ...withoutChecklist } = REQUIRED_SCHEMA;
    const db = createFixtureDatabase({
      ...withoutChecklist,
      TMTask: REQUIRED_SCHEMA.TMTask.filter((column) => column !== "reminderTime"),
    });
    const check = () => {
      assertSchema(db);
    };
    expect(check).toThrow(ThingsSchemaError);
    expect(check).toThrow("missing TMTask.reminderTime, table TMChecklistItem");
  });
});

test("THINGS_DATABASE overrides discovery", () => {
  expect(findDatabase({ THINGS_DATABASE: "/tmp/things.sqlite" })).toBe("/tmp/things.sqlite");
});
