import type { Color, EngineInterface, On, PluginOptions, SessionContextUsage } from "claude-code";

const MOD = "session-config";

const FAMILIES = ["opus", "sonnet", "haiku", "fable"] as const;
const DEFAULT_EFFORT = "high";

function modelFamily(id: string | undefined): string | undefined {
  const hay = (id ?? "").toLowerCase();
  return FAMILIES.find((family) => hay.includes(family));
}

// Static key help the engine repeats on every idle prompt. Matched exactly, so
// reworded text falls through and the line draws as the engine has it.
const KEY_HELP = new Set(["(shift+tab to cycle)", "← for agents", "esc to interrupt"]);

// The tasks-dialog key, shortened to its arrow and attached to the count before it.
const MANAGE = "↓ to manage";

function joined(parts: string[]): string {
  return parts.join(SEPARATOR).replace(`${SEPARATOR}${MANAGE}`, " ↓").replace(MANAGE, "↓");
}

// The mode pill is drawn outside the hint, and a mod can't read it. The room
// left for the hint assumes the widest common pill (`⏵⏵ accept edits on`) plus
// the indent and the engine's separator. A hint past the row wraps that
// separator onto a line of its own.
const ROW_RESERVE = 25;

const SEPARATOR = " · ";

// Below this width the mode labels wrap under the hint, so only the dial stays.
const NARROW = 60;

const graphemes = new Intl.Segmenter();

function cells(text: string): number {
  return [...graphemes.segment(text)].length;
}

/** The hint without key help, carrying the label only when nothing else is left. */
export function hintOf(
  hint: string,
  label: string[],
  columns?: number,
): { hint: string; hasLabel: boolean } {
  const parts = hint.split(SEPARATOR).filter((part) => part !== "" && !KEY_HELP.has(part.trim()));
  if (parts.length > 0) {
    return { hint: joined(parts), hasLabel: false };
  }
  const room = columns === undefined ? Infinity : columns - ROW_RESERVE;
  for (const part of label) {
    if (cells([...parts, part].join(SEPARATOR)) > room) {
      break;
    }
    parts.push(part);
  }
  return { hint: parts.join(SEPARATOR), hasLabel: parts.length > 0 };
}

// Nerd Font md-circle-slice-1 through 8, an eight-step fill ramp.
const DIAL_BASE = 0xf_0a_9e;

export interface Dial {
  glyph: string;
  percent: number;
  color: Color;
}

// Past 200k tokens a long-context model degrades before the window fills. The
// color therefore runs ahead of the fill there.
export function dialOf({
  tokens,
  percent,
}: Pick<SessionContextUsage, "tokens" | "percent">): Dial | undefined {
  if (percent === undefined) {
    return undefined;
  }
  const pct = Math.round(percent);
  const exceeds = (tokens ?? 0) > 200_000;
  let color: Color;
  if (pct >= 80 || (exceeds && pct >= 45)) {
    color = "error";
  } else if (pct >= 65) {
    color = "claude";
  } else if (pct >= 40 || exceeds) {
    color = "warning";
  } else {
    color = "success";
  }
  const glyph = String.fromCodePoint(DIAL_BASE + Math.min(7, Math.floor((pct * 7) / 100)));
  return { glyph, percent: pct, color };
}

/** Comma-separated `TERM_PROGRAM` values, matched case-insensitively. */
export function termsOf(list: unknown): Set<string> {
  if (typeof list !== "string") {
    return new Set();
  }
  return new Set(
    list
      .split(",")
      .map((term) => term.trim().toLowerCase())
      .filter((term) => term !== ""),
  );
}

function dialMark(dial: Dial, config: Config): string {
  return config.isPlainTerminal ? `${dial.percent}%` : dial.glyph;
}

interface Config {
  family?: string | undefined;
  effort?: string | number | undefined;
  label: string[];
  dial?: Dial | undefined;
  /** Whether the last prompt hint carried the label, so the mode labels leave it out. */
  isInHint: boolean;
  /** Whether `TERM_PROGRAM` is one the `plainTerminals` option names. */
  isPlainTerminal: boolean;
}

function labelOf({ family, effort }: Config): string[] {
  const parts: string[] = [];
  if (family !== undefined) {
    parts.push(family);
  }
  if (typeof effort === "string" && effort !== DEFAULT_EFFORT) {
    parts.push(effort);
  }
  return parts;
}

function refresh($: EngineInterface, config: Config) {
  const label = labelOf(config);
  if (label.join(SEPARATOR) === config.label.join(SEPARATOR)) {
    return;
  }
  config.label = label;
  $.ui.invalidate("ui.render");
  void $.modEvents.emit({
    mod: MOD,
    event: "config.change",
    detail: { label: label.join(SEPARATOR) },
  });
}

function redial($: EngineInterface, config: Config, context: SessionContextUsage) {
  const dial = dialOf(context);
  if (dial?.percent === config.dial?.percent && dial?.color === config.dial?.color) {
    return;
  }
  config.dial = dial;
  $.ui.invalidate("ui.render");
}

export function register(on: On, options: PluginOptions): void {
  const config: Config = { label: [], isInHint: false, isPlainTerminal: false };
  const plainTerminals = termsOf(options.plainTerminals);

  on("session.start", async ($, e, next) => {
    const term = await $.env.get("TERM_PROGRAM");
    config.isPlainTerminal = term !== undefined && plainTerminals.has(term.toLowerCase());
    config.family = modelFamily(await $.session.model());
    void $.modEvents.emit({ mod: MOD, event: "session.start" });
    refresh($, config);
    redial($, config, (await $.session.usage()).context);
    return next(e);
  }).catch(($, e, next) => next(e));

  on("session.measure", ($, e, next) => {
    if (e.changed.includes("context")) {
      redial($, config, e.context);
    }
    return next(e);
  });

  on("session.model", async ($, e, next) => {
    const result = await next(e);
    config.family = modelFamily(result.value);
    refresh($, config);
    return result;
  }).catch(($, e, next) => next(e));

  on("turn.step", async function* ($, e, next) {
    if (e.agentId === undefined) {
      config.family = modelFamily(e.model) ?? config.family;
      config.effort = e.effort;
      refresh($, config);
    }
    return yield* next(e);
  });

  // The engine draws a separator after the mode pill even for an empty hint,
  // so an otherwise empty hint carries the label.
  // A label in the hint takes the dial with it, two cells ahead of the text.
  // The apps show the model and context in their own controls, so off the
  // terminal only the key help goes.
  on("ui.render", { component: "PromptHint" }, async ($, e, next) => {
    if (e.surface !== "terminal") {
      const { hint } = hintOf(e.props.hint, []);
      return hint === e.props.hint ? next(e) : next({ ...e, props: { ...e.props, hint } });
    }
    const { dial } = config;
    const columns = e.viewport?.columns;
    const mark = dial === undefined ? undefined : dialMark(dial, config);
    const room = columns === undefined || mark === undefined ? columns : columns - cells(mark) - 1;
    const { hint, hasLabel } = hintOf(e.props.hint, config.label, room);
    if (hasLabel !== config.isInHint) {
      config.isInHint = hasLabel;
      $.ui.invalidate("ui.render");
    }
    const drawn = hint === e.props.hint ? next(e) : next({ ...e, props: { ...e.props, hint } });
    if (!hasLabel || dial === undefined || mark === undefined) {
      return drawn;
    }
    const { Box, Text } = $.ui.resolve(e);
    return (
      <Box flexDirection="row">
        <Text color={dial.color}>{`${mark} `}</Text>
        {await drawn}
      </Box>
    );
  });

  // Agent rows repeat what the hint's task counts already say.
  on("ui.render", { component: "AgentRow" }, ($, e, next) =>
    next({ ...e, props: { ...e.props, isHidden: true } }),
  );

  on("ui.render", { component: "SessionMode" }, ($, e, next) => {
    const isNarrow = (e.viewport?.columns ?? Infinity) < NARROW;
    if (config.isInHint || e.surface !== "terminal") {
      return next(e);
    }
    const label = isNarrow ? [] : config.label;
    const { dial } = config;
    if (dial === undefined && label.length === 0) {
      return next(e);
    }
    const modes = [...e.props.modes, label.join(SEPARATOR)].filter((m) => m !== "").join(" & ");
    const { Box, Text } = $.ui.resolve(e);
    return (
      <Box>
        {dial === undefined ? null : <Text color={dial.color}>{dialMark(dial, config)}</Text>}
        {modes === "" ? null : <Text dimColor>{dial === undefined ? modes : ` ${modes}`}</Text>}
      </Box>
    );
  });
}
