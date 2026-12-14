import type { On, SessionRateLimit, UsageUnit } from "claude-code";
import { describe, expect, mock, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import { BANDS, crossedBand, evaluate, formatDuration, formatResetTime } from "./bands";

const FIVE_RESETS = "2026-10-06T21:00:00.000Z";
const SEVEN_RESETS = "2026-10-12T06:00:00.000Z";
const NOW = Date.parse("2026-10-06T16:00:00.000Z");

function limits(fivePct: number, sevenPct = 0, fiveResets = FIVE_RESETS): SessionRateLimit[] {
  return [
    { kind: "five_hour", percentUsed: fivePct, resetsAt: fiveResets },
    { kind: "seven_day", percentUsed: sevenPct, resetsAt: SEVEN_RESETS },
  ];
}

interface World {
  events: unknown[];
  announced: unknown[];
  logs: string[];
}

function worldOf(
  on: On,
  { append = "refuse" }: { append?: "refuse" | "land" | "throw" } = {},
): World {
  const world: World = { events: [], announced: [], logs: [] };
  mock.clock(on, { now: NOW });
  if (append === "refuse") {
    on("session.append", () => ({ deny: "refused" }));
  }
  on("ui.log", ($, e) => {
    world.logs.push(e.text);
    return { value: undefined };
  });
  if (append === "throw") {
    on("session.append", () => {
      throw new Error("append failed");
    });
  }
  on("engine.create", async ($, e, next) => ({
    ...(await next(e)),
    modEvents: { emit: () => Promise.resolve() },
  }));
  on("modEvents.emit", ($, e) => {
    world.events.push(e);
    return { value: undefined };
  });
  on("session.measure", ($, e) => ({ changed: e.changed }));
  on("session.start", ($, e) => ({ cwd: e.cwd }));
  on("command.register", () => ({ value: { command: "session-limit" } }));
  on("state.set", ($, e, next) => {
    world.announced.push(e.value);
    return next(e);
  });
  return world;
}

function sessionLimitCommand($: Engine, args: string) {
  return $.command.run({
    command: "session-limit",
    args,
    origin: { kind: "composer" },
    presentation: { isFullscreen: false, columns: 120 },
  });
}

function measure($: Engine, rateLimits: SessionRateLimit[], changed: UsageUnit[] = ["rateLimits"]) {
  return $.session.measure({ context: { window: 200_000 }, rateLimits, changed });
}

describe("bands", () => {
  test("maps a percentage to the highest band it has crossed", () => {
    const five = BANDS.five_hour ?? [];
    const seven = BANDS.seven_day ?? [];
    expect([89, 90, 94, 95, 99, 100].map((pct) => crossedBand(pct, five)?.threshold ?? 0)).toEqual([
      0, 90, 90, 95, 95, 100,
    ]);
    expect([94, 95, 100].map((pct) => crossedBand(pct, seven)?.threshold ?? 0)).toEqual([
      0, 95, 95,
    ]);
  });

  test("announces only the highest newly crossed band", () => {
    const { crossings, announced } = evaluate(limits(96), {}, NOW);
    expect(crossings.map((c) => c.threshold)).toEqual([95]);
    expect(announced.five_hour).toEqual({ band: 95, resetsAt: FIVE_RESETS });
  });

  test("stays quiet for a band already announced in the same block", () => {
    const prev = { five_hour: { band: 95, resetsAt: FIVE_RESETS } };
    expect(evaluate(limits(97), prev, NOW).crossings).toEqual([]);
  });

  test("re-arms when the block rolls over", () => {
    const prev = { five_hour: { band: 95, resetsAt: "2026-10-06T16:00:00.000Z" } };
    expect(evaluate(limits(91), prev, NOW).crossings.map((c) => c.threshold)).toEqual([90]);
  });

  test("the exhausted message schedules a wake-up only within the horizon", () => {
    const soon = new Date(NOW + 30 * 60 * 1000).toISOString();
    const later = new Date(NOW + 2 * 60 * 60 * 1000).toISOString();
    const past = new Date(NOW - 60 * 1000).toISOString();
    const message = (resets: string) =>
      evaluate(limits(100, 0, resets), {}, NOW).crossings[0]?.message ?? "";
    expect(message(soon)).toContain("schedule a wake-up");
    expect(message(later)).toContain("tell the user to return");
    expect(message(past)).toContain("tell the user to return");
  });

  test("the exhausted message claims overage spend only when overage is on", () => {
    const message = (overage: boolean) =>
      evaluate(limits(100), {}, NOW, overage).crossings[0]?.message ?? "";
    expect(message(false)).not.toContain("overage");
    expect(message(true)).toContain("spends overage credits");
  });

  test("states the time left before the reset", () => {
    const message = evaluate(limits(90), {}, NOW).crossings[0]?.message ?? "";
    expect(message).toContain(`resets in 5 h, at ${formatResetTime(FIVE_RESETS)}`);
  });

  test("formats durations at a useful grain", () => {
    expect(
      [30_000, 7 * 60_000, 65 * 60_000, 3 * 3_600_000, 26 * 3_600_000, 80 * 3_600_000].map(
        formatDuration,
      ),
    ).toEqual(["1 min", "7 min", "1 h 5 min", "3 h", "26 h", "3 days"]);
  });

  test("holds a band while the window is on pace to reset first", () => {
    const soon = (minutesLeft: number) => new Date(NOW + minutesLeft * 60_000).toISOString();
    const at = (pct: number, minutesLeft: number) =>
      evaluate(limits(pct, 0, soon(minutesLeft)), {}, NOW);
    const near = at(90, 7);
    expect(near.crossings).toEqual([]);
    expect(near.paced.map((c) => c.threshold)).toEqual([90]);
    expect(near.announced.five_hour).toEqual({ band: 0, resetsAt: soon(7), paced: 90 });
    expect(at(95, 7).crossings).toEqual([]);
    expect(at(100, 7).crossings.map((c) => c.threshold)).toEqual([100]);
    expect(at(90, 60).crossings[0]?.message).toContain("avoid starting");
    expect(at(95, 30).crossings[0]?.message).toContain("Prefer finishing in-flight work");
  });

  test("reports a held band once and warns when the pace turns", () => {
    const resets = new Date(NOW + 7 * 60_000).toISOString();
    const first = evaluate(limits(90, 0, resets), {}, NOW);
    const again = evaluate(limits(91, 0, resets), first.announced, NOW);
    expect(again.paced).toEqual([]);
    expect(again.crossings).toEqual([]);
    const later = evaluate(limits(99, 0, resets), again.announced, NOW);
    expect(later.crossings.map((c) => c.threshold)).toEqual([95]);
  });

  test("falls back to cutting back when the reset time is unknown", () => {
    const { crossings } = evaluate([{ kind: "five_hour", percentUsed: 90 }], {}, NOW);
    expect(crossings[0]?.message).toContain("resets at an unknown time");
    expect(crossings[0]?.message).toContain("avoid starting");
  });

  test("warns on the 7-day window alone", () => {
    const { crossings } = evaluate(limits(10, 95), {}, NOW);
    expect(crossings.map((c) => [c.kind, c.threshold])).toEqual([["seven_day", 95]]);
    expect(crossings[0]?.message).toContain("7-day usage limit");
  });
});

describe("register", () => {
  test("records the windows without announcing below the bands", async ($, on) => {
    const world = worldOf(on);
    await measure($, limits(42, 13));
    expect(world.announced).toEqual([
      {
        five_hour: { band: 0, resetsAt: FIVE_RESETS },
        seven_day: { band: 0, resetsAt: SEVEN_RESETS },
      },
    ]);
  });

  test("emits session.start", async ($, on) => {
    const world = worldOf(on);
    await $.session.start({ surface: "terminal", isInteractive: true, cwd: "/work" });
    expect(world.events).toEqual([{ mod: "session-limit", event: "session.start" }]);
  });

  test("logs a refused injection with the bands it carried", async ($, on) => {
    const world = worldOf(on);
    await measure($, limits(95, 95));
    expect(world.events).toEqual([
      {
        mod: "session-limit",
        event: "inject",
        ok: false,
        detail: {
          crossings: [
            { kind: "five_hour", threshold: 95, percentUsed: 95, resetsAt: FIVE_RESETS },
            { kind: "seven_day", threshold: 95, percentUsed: 95, resetsAt: SEVEN_RESETS },
          ],
          uuid: null,
          error: "refused",
        },
      },
    ]);
  });

  test("leaves a refused band unannounced so the next measurement retries", async ($, on) => {
    const world = worldOf(on);
    await measure($, limits(42));
    await measure($, limits(90));
    await measure($, limits(91));
    expect(world.announced).toHaveLength(1);
    expect(world.events.map((event) => JSON.stringify(event))).toEqual([
      expect.stringContaining('"percentUsed":90'),
      expect.stringContaining('"percentUsed":91'),
    ]);
  });

  test("announces a band once the injection lands", async ($, on) => {
    const world = worldOf(on, { append: "land" });
    await measure($, limits(90));
    await measure($, limits(91));
    const announced = {
      five_hour: { band: 90, resetsAt: FIVE_RESETS },
      seven_day: { band: 0, resetsAt: SEVEN_RESETS },
    };
    expect(world.announced).toEqual([announced, announced]);
    expect(world.events).toEqual([expect.objectContaining({ event: "inject", ok: true })]);
    expect(world.logs).toEqual([
      `Usage notice sent to Claude: 5-hour limit at 90% (resets ${formatResetTime(FIVE_RESETS)})`,
    ]);
  });

  test("logs a held band as paced without appending it", async ($, on) => {
    const world = worldOf(on, { append: "land" });
    const resets = new Date(NOW + 7 * 60_000).toISOString();
    await measure($, limits(90, 0, resets));
    await measure($, limits(91, 0, resets));
    expect(world.logs).toEqual([]);
    expect(world.events).toEqual([
      expect.objectContaining({
        event: "paced",
        detail: {
          crossings: [{ kind: "five_hour", threshold: 90, percentUsed: 90, resetsAt: resets }],
        },
      }),
    ]);
  });

  test("logs nothing to the user when the injection is refused", async ($, on) => {
    const world = worldOf(on);
    await measure($, limits(95, 95));
    expect(world.logs).toEqual([]);
  });

  // The engine skips a throwing hook, so the row still lands beneath it.
  test("reports a landed injection when an append hook throws", async ($, on) => {
    const world = worldOf(on, { append: "throw" });
    const result = await measure($, limits(90));
    expect(result).toEqual({ changed: ["rateLimits"] });
    expect(world.announced).toHaveLength(1);
    expect(world.logs).toHaveLength(1);
    expect(world.events).toEqual([expect.objectContaining({ event: "inject", ok: true })]);
  });

  test("announces a limit with no reset time", async ($, on) => {
    const world = worldOf(on, { append: "land" });
    await measure($, [{ kind: "five_hour", percentUsed: 90 }]);
    expect(world.announced).toEqual([{ five_hour: { band: 90, resetsAt: "" } }]);
    expect(world.logs).toEqual(["Usage notice sent to Claude: 5-hour limit at 90%"]);
    expect(world.events).toEqual([
      expect.objectContaining({
        detail: expect.objectContaining({
          crossings: [{ kind: "five_hour", threshold: 90, percentUsed: 90, resetsAt: null }],
        }),
      }),
    ]);
  });

  // oxlint-disable-next-line vitest/prefer-each -- claude-code/testing has no test.each.
  for (const [reason, reannounced] of [
    ["clear", true],
    ["resume", true],
    ["prompt_input_exit", false],
  ] as const) {
    test(`after a session ends on ${reason}, re-announces a band: ${reannounced}`, async ($, on) => {
      const world = worldOf(on, { append: "land" });
      on("session.end", (_, e) => ({ sessionId: e.sessionId }));
      await measure($, limits(90));
      await $.session.end({ reason, sessionId: "s1", resume: { id: "s1" } });
      await measure($, limits(91));
      expect(world.logs).toHaveLength(reannounced ? 2 : 1);
    });
  }

  test("ignores measurements where rate limits did not move", async ($, on) => {
    const world = worldOf(on);
    await measure($, limits(99), ["context"]);
    expect(world.announced).toEqual([]);
    expect(world.events).toEqual([]);
  });

  test("stays idle off a subscription", async ($, on) => {
    const world = worldOf(on);
    await measure($, []);
    expect(world.announced).toEqual([{}]);
    expect(world.events).toEqual([]);
  });

  test(
    "the muted option records a crossing without appending it",
    { options: { muted: true } },
    async ($, on) => {
      const world = worldOf(on, { append: "land" });
      await measure($, limits(90));
      expect(world.logs).toEqual([]);
      expect(world.announced).toEqual([
        {
          five_hour: { band: 90, resetsAt: FIVE_RESETS },
          seven_day: { band: 0, resetsAt: SEVEN_RESETS },
        },
      ]);
      expect(world.events).toEqual([
        expect.objectContaining({
          event: "muted",
          detail: expect.objectContaining({ source: "machine" }),
        }),
      ]);
    },
  );

  test("/session-limit off mutes the session", async ($, on) => {
    const world = worldOf(on, { append: "land" });
    expect((await sessionLimitCommand($, "off")).text).toBe(
      "Usage limit notices muted (this session)",
    );
    await measure($, limits(90));
    expect(world.logs).toEqual([]);
  });

  test(
    "/session-limit on overrides the muted option for the session",
    { options: { muted: true } },
    async ($, on) => {
      const world = worldOf(on, { append: "land" });
      expect((await sessionLimitCommand($, "")).text).toBe(
        "Usage limit notices muted (machine default)",
      );
      expect((await sessionLimitCommand($, "on")).text).toBe(
        "Usage limit notices on (this session)",
      );
      await measure($, limits(90));
      expect(world.logs).toHaveLength(1);
    },
  );

  test("/session-limit rejects an unknown argument", async ($, on) => {
    worldOf(on);
    expect((await sessionLimitCommand($, "never")).text).toBe("Usage: /session-limit [on|off]");
  });
});
