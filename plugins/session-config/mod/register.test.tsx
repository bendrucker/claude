import type { AgentInfo, On, TurnStepInput } from "claude-code";
import { describe, expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import { dialOf, hintOf } from "./register.tsx";
import type { Json } from "../../../packages/decode/index";

const START = { surface: "terminal", isInteractive: true, cwd: "/work" } as const;

const OPUS = "claude-opus-5-5";
const SONNET = "claude-sonnet-5-5";

const IDLE_AUTO = "(shift+tab to cycle) · ← for agents";

function worldOf(on: On, model: string, term?: string) {
  const events: {
    event: string;
    detail?: Readonly<Record<string, Json | undefined>> | undefined;
  }[] = [];
  const hints: string[] = [];
  const invalidations: unknown[] = [];
  on("engine.create", async ($, e, next) => ({
    ...(await next(e)),
    modEvents: { emit: () => Promise.resolve() },
  }));
  on("modEvents.emit", ($, e) => {
    events.push(e);
    return { value: undefined };
  });
  on("session.start", ($, e) => ({ cwd: e.cwd }));
  on("session.model", () => ({ value: model }));
  on("env.get", () => ({ value: term }));
  on("ui.invalidate", ($, e) => {
    invalidations.push(e);
    return { value: undefined };
  });
  on("ui.render", { component: "PromptHint" }, ($, e) => {
    hints.push(e.props.hint);
    return $.ui.resolve(e).Text({ children: e.props.hint });
  });
  on("ui.render", { component: "SessionMode" }, ($, e) =>
    $.ui.resolve(e).Text({ children: e.props.modes.join(" & ") }),
  );
  on("session.measure", ($, e) => ({ changed: e.changed }));
  on("turn.step", async function* () {
    yield* await Promise.resolve([]);
    return {
      turnId: "t1",
      index: 0,
      answer: "",
      toolUses: [],
      serverToolUses: [],
      stopReason: "end_turn",
      usage: null,
    };
  });
  const shown = async (
    $: Engine,
    hint = IDLE_AUTO,
    surface: "terminal" | "desktop" = "terminal",
  ) => {
    await $.ui.mount({
      plugin: "session-config",
      surface,
      component: "PromptHint",
      props: { isDraft: false, isWorking: false, hint },
    });
    return hints.at(-1);
  };
  const right = async (
    $: Engine,
    current: readonly string[] = [],
    columns = 120,
    surface: "terminal" | "desktop" = "terminal",
  ) => {
    const ui = await $.ui.mount({
      plugin: "session-config",
      surface,
      component: "SessionMode",
      props: { modes: current },
      viewport: { columns, rows: 40 },
    });
    const texts = await ui.findAll({ type: "Text" });
    await ui.unmount();
    return texts.map((t) => ({ text: t.text, color: t.props.color })).filter((t) => t.text !== "");
  };
  return { events, invalidations, shown, right };
}

const measure = (percent: number | undefined, tokens = 0) => ({
  context: { window: 1_000_000, tokens, ...(percent !== undefined && { percent }) },
  rateLimits: [],
  changed: ["context" as const],
});

function makeAgentRow(overrides: Partial<AgentInfo> = {}) {
  return {
    id: "a1",
    description: "",
    type: "Explore",
    status: "running",
    kind: "local_agent",
    taskStatus: "running",
    label: "",
    startTime: 0,
    cwd: "/work",
    tokenCount: 0,
    tokenSamples: [],
    hasRow: true,
    rowIds: ["a1"],
    isHidden: false,
    ...overrides,
  } satisfies AgentInfo & { rowIds: string[]; isHidden: boolean };
}

function rowWorldOf(on: On) {
  on("ui.render", { component: "AgentRow" }, ($, e) =>
    $.ui.resolve(e).Text({ children: e.props.isHidden ? "hidden" : "shown" }),
  );
}

async function step($: Engine, model: string, effort?: TurnStepInput["effort"]) {
  const input: TurnStepInput = {
    turnId: "t1",
    index: 0,
    model,
    messageCount: 1,
    ...(effort !== undefined && { effort }),
  };
  for await (const _ of $.turn.step(input)) {
    // Drain the turn so every handler runs.
  }
}

describe("register", () => {
  test("opus at high effort shows the family alone", async ($, on) => {
    const w = worldOf(on, OPUS);
    await $.session.start(START);
    await step($, OPUS, "high");
    expect(await w.shown($)).toBe("opus");
    expect(w.events.map((e) => e.event).toSorted()).toEqual(["config.change", "session.start"]);
  });

  test("sonnet at high effort shows the family alone", async ($, on) => {
    const w = worldOf(on, SONNET);
    await $.session.start(START);
    await step($, SONNET, "high");
    expect(await w.shown($)).toBe("sonnet");
  });

  test("opus at low effort adds the level", async ($, on) => {
    const w = worldOf(on, OPUS);
    await $.session.start(START);
    await step($, OPUS, "low");
    expect(await w.shown($)).toBe("opus · low");
  });

  test("the level appears once a turn reports it", async ($, on) => {
    const w = worldOf(on, SONNET);
    await $.session.start(START);
    expect(await w.shown($)).toBe("sonnet");
    await step($, SONNET, "low");
    expect(await w.shown($)).toBe("sonnet · low");
    expect(w.events.filter((e) => e.event === "config.change").map((e) => e.detail)).toEqual([
      { label: "sonnet" },
      { label: "sonnet · low" },
    ]);
  });

  test("live hint parts keep the row, and the label moves to the mode labels", async ($, on) => {
    const w = worldOf(on, SONNET);
    await $.session.start(START);
    await step($, SONNET, "low");
    expect(await w.shown($, "1 shell · esc to interrupt · ↓ to manage")).toBe("1 shell ↓");
    expect(await w.right($, ["focus"])).toEqual([
      { text: "focus & sonnet · low", color: undefined },
    ]);
  });

  test("a label carried by the hint stays out of the mode labels", async ($, on) => {
    const w = worldOf(on, OPUS);
    await $.session.start(START);
    expect(await w.shown($)).toBe("opus");
    expect(await w.right($)).toEqual([]);
  });

  test("the dial leads the mode labels and tracks the context", async ($, on) => {
    const w = worldOf(on, OPUS);
    await $.session.start(START);
    await w.shown($, "1 shell");
    await $.session.measure(measure(30));
    expect(await w.right($)).toEqual([
      { text: "\u{f0aa0}", color: "success" },
      { text: " opus", color: undefined },
    ]);
    await $.session.measure(measure(85));
    expect((await w.right($))[0]).toEqual({ text: "\u{f0aa3}", color: "error" });
  });

  test("a label in the hint carries the dial ahead of it", async ($, on) => {
    worldOf(on, OPUS);
    await $.session.start(START);
    await $.session.measure(measure(30));
    const ui = await $.ui.mount({
      plugin: "session-config",
      surface: "terminal",
      component: "PromptHint",
      props: { isDraft: false, isWorking: false, hint: IDLE_AUTO },
      viewport: { columns: 80, rows: 40 },
    });
    const texts = await ui.findAll({ type: "Text" });
    expect(texts.map((t) => [t.text, t.props.color])).toEqual([
      ["\u{f0aa0} ", "success"],
      ["opus", undefined],
    ]);
  });

  test("a narrow row keeps the dial and drops the label", async ($, on) => {
    const w = worldOf(on, OPUS);
    await $.session.start(START);
    await w.shown($, "1 shell");
    await $.session.measure(measure(30));
    expect(await w.right($, [], 45)).toEqual([{ text: "\u{f0aa0}", color: "success" }]);
  });

  test("the desktop app gets neither the dial nor the label", async ($, on) => {
    const w = worldOf(on, OPUS);
    await $.session.start(START);
    await $.session.measure(measure(30));
    expect(await w.shown($, IDLE_AUTO, "desktop")).toBe("");
    expect(await w.right($, ["focus"], 120, "desktop")).toEqual([
      { text: "focus", color: undefined },
    ]);
  });

  test(
    "a terminal named in plainTerminals draws the dial as a percentage",
    { options: { plainTerminals: "Apple_Terminal, rex" } },
    async ($, on) => {
      const w = worldOf(on, OPUS, "rex");
      await $.session.start(START);
      await w.shown($, "1 shell");
      await $.session.measure(measure(30));
      expect((await w.right($))[0]).toEqual({ text: "30%", color: "success" });
    },
  );

  test("agent rows are hidden", async ($, on) => {
    rowWorldOf(on);
    const ui = await $.ui.mount({
      plugin: "session-config",
      surface: "terminal",
      component: "AgentRow",
      props: makeAgentRow(),
    });
    expect((await ui.find({ type: "Text" }))?.text).toBe("hidden");
  });

  test("a numeric effort adds no level", async ($, on) => {
    const w = worldOf(on, SONNET);
    await $.session.start(START);
    await step($, SONNET, 4096);
    expect(await w.shown($)).toBe("sonnet");
  });

  test("a model switch shows on the next main-loop step", async ($, on) => {
    const w = worldOf(on, OPUS);
    await $.session.start(START);
    expect(await w.shown($)).toBe("opus");
    await step($, SONNET, "high");
    expect(await w.shown($)).toBe("sonnet");
  });

  test("a repeated step with the same config draws no new frame", async ($, on) => {
    const w = worldOf(on, OPUS);
    await $.session.start(START);
    await step($, OPUS, "low");
    await step($, OPUS, "low");
    expect(w.invalidations).toHaveLength(2);
  });

  test("dialOf fills in eighths and colors by fill, earlier past 200k tokens", () => {
    const cases = [
      { name: "unknown", percent: undefined, tokens: 0, want: undefined },
      {
        name: "empty",
        percent: 0,
        tokens: 0,
        want: { glyph: "\u{f0a9e}", percent: 0, color: "success" },
      },
      {
        name: "low",
        percent: 39,
        tokens: 0,
        want: { glyph: "\u{f0aa0}", percent: 39, color: "success" },
      },
      {
        name: "mid",
        percent: 40,
        tokens: 0,
        want: { glyph: "\u{f0aa0}", percent: 40, color: "warning" },
      },
      {
        name: "high",
        percent: 65,
        tokens: 0,
        want: { glyph: "\u{f0aa2}", percent: 65, color: "claude" },
      },
      {
        name: "critical",
        percent: 80,
        tokens: 0,
        want: { glyph: "\u{f0aa3}", percent: 80, color: "error" },
      },
      {
        name: "full",
        percent: 100,
        tokens: 0,
        want: { glyph: "\u{f0aa5}", percent: 100, color: "error" },
      },
      {
        name: "low past 200k",
        percent: 25,
        tokens: 250_000,
        want: { glyph: "\u{f0a9f}", percent: 25, color: "warning" },
      },
      {
        name: "mid past 200k",
        percent: 45,
        tokens: 450_000,
        want: { glyph: "\u{f0aa1}", percent: 45, color: "error" },
      },
    ];
    for (const { name, percent, tokens, want } of cases) {
      expect([name, dialOf({ tokens, ...(percent !== undefined && { percent }) })]).toEqual([
        name,
        want,
      ]);
    }
  });

  test("hintOf drops key help, shortens the tasks key, and fits a lone label to the row", () => {
    const cases = [
      { name: "idle auto, no label", hint: IDLE_AUTO, label: [], columns: 45, want: "" },
      { name: "idle auto", hint: IDLE_AUTO, label: ["opus"], columns: 45, want: "opus" },
      {
        name: "off-default at phone width",
        hint: IDLE_AUTO,
        label: ["sonnet", "low"],
        columns: 45,
        want: "sonnet · low",
      },
      {
        name: "a live part leaves the label out",
        hint: "↓ to manage",
        label: ["haiku", "medium"],
        columns: 45,
        want: "↓",
      },
      {
        name: "a count keeps the shortened key and leaves the label out",
        hint: "(shift+tab to cycle) · 1 shell · esc to interrupt · ↓ to manage",
        label: ["sonnet", "low"],
        columns: 45,
        want: "1 shell ↓",
      },
      {
        name: "esc help alone gives the row to the label",
        hint: "(shift+tab to cycle) · esc to interrupt",
        label: ["sonnet", "low"],
        columns: 45,
        want: "sonnet · low",
      },
      {
        name: "no viewport, no limit",
        hint: IDLE_AUTO,
        label: ["sonnet", "low"],
        columns: undefined,
        want: "sonnet · low",
      },
    ];
    for (const { name, hint, label, columns, want } of cases) {
      expect([name, hintOf(hint, label, columns).hint]).toEqual([name, want]);
    }
  });
});
