import type { SessionRateLimit } from "claude-code";
import type { SessionLimitAnnounced } from "../types";

export interface Reading {
  kind: string;
  percentUsed: number;
  resetsAt?: string | undefined;
  nowMs: number;
  overage: boolean;
}

export interface Band {
  threshold: number;
  // An exhausted band warns even when the reset is near. The rest wait while the
  // window is on pace to reset first, since any notice makes the model economize.
  exhausted?: true;
  message: (reading: Reading) => string;
}

export type Announced = SessionLimitAnnounced;

export interface Crossing {
  kind: string;
  threshold: number;
  percentUsed: number;
  resetsAt: string | undefined;
  message: string;
}

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

// Auto-scheduling a wake-up caps out around an hour. Past this horizon the model
// defers to the user.
const WAKEUP_HORIZON_MS = 55 * MINUTE_MS;

const WINDOW_MS: Record<string, number> = { five_hour: 5 * HOUR_MS, seven_day: 7 * 24 * HOUR_MS };

function msUntilReset({ resetsAt, nowMs }: Reading): number {
  return resetsAt == null ? Number.NaN : Date.parse(resetsAt) - nowMs;
}

// Projects usage at the reset from the window's average pace so far. A burst late
// in the window outruns the projection, and the exhausted band catches that.
export function onPace(reading: Reading): boolean {
  const window = WINDOW_MS[reading.kind];
  const remaining = msUntilReset(reading);
  if (window == null || !(remaining > 0) || remaining >= window) {
    return false;
  }
  const elapsed = window - remaining;
  return (reading.percentUsed * window) / elapsed < 100;
}

export function formatDuration(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / MINUTE_MS));
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours >= 48) {
    return `${Math.round(hours / 24)} days`;
  }
  const rest = minutes % 60;
  return rest === 0 || hours >= 10 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function formatResetTime(resetsAt: string | undefined): string {
  if (resetsAt == null) {
    return "at an unknown time";
  }
  return new Date(resetsAt).toLocaleString([], {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

// The model has no clock, so a wall time alone can't tell it how close the reset is.
export function describeReset(reading: Reading): string {
  const remaining = msUntilReset(reading);
  if (!(remaining > 0)) {
    return `resets ${formatResetTime(reading.resetsAt)}`;
  }
  return `resets in ${formatDuration(remaining)}, at ${formatResetTime(reading.resetsAt)}`;
}

function nearing(label: string, guidance: string) {
  return (reading: Reading): string =>
    `You are at ${Math.round(reading.percentUsed)}% of the ${label} (${describeReset(reading)}). ${guidance}`;
}

export const BANDS: Record<string, Band[]> = {
  five_hour: [
    {
      threshold: 90,
      message: nearing(
        "current 5-hour usage block",
        "Favor efficient work and avoid starting large non-essential tasks.",
      ),
    },
    {
      threshold: 95,
      message: nearing(
        "current 5-hour usage block",
        "Prefer finishing in-flight work over starting anything new, and batch tool calls.",
      ),
    },
    {
      threshold: 100,
      exhausted: true,
      message: (reading) => {
        const reset = formatResetTime(reading.resetsAt);
        const remaining = msUntilReset(reading);
        const withinHorizon = remaining > 0 && remaining <= WAKEUP_HORIZON_MS;
        const resume = withinHorizon
          ? `then schedule a wake-up for just after ${reset} (no need to ask) so work resumes on a fresh block, and stop`
          : `then tell the user to return at ${reset} to resume on a fresh block, and stop`;
        const spend = reading.overage ? " Every further request now spends overage credits." : "";
        return `The 5-hour usage block is exhausted (${describeReset(reading)}).${spend} Finish only in-flight work, ${resume}. Start no new work.`;
      },
    },
  ],
  seven_day: [
    {
      threshold: 95,
      message: nearing(
        "7-day usage limit",
        "A 5-hour wait will not restore this. Minimize spend until the weekly reset.",
      ),
    },
  ],
};

const LABELS: Record<string, string> = { five_hour: "5-hour", seven_day: "7-day" };

export function summarize(crossings: readonly Crossing[]): string {
  const parts = crossings.map(({ kind, percentUsed, resetsAt }) => {
    const reset = resetsAt == null ? "" : ` (resets ${formatResetTime(resetsAt)})`;
    return `${LABELS[kind] ?? kind} limit at ${percentUsed}%${reset}`;
  });
  return `Usage notice sent to Claude: ${parts.join(", ")}`;
}

export function crossedBand(percentUsed: number, bands: readonly Band[]): Band | undefined {
  return bands.findLast((band) => percentUsed >= band.threshold);
}

export function evaluate(
  limits: readonly SessionRateLimit[],
  prev: Announced,
  nowMs: number,
  overage = false,
): { announced: Announced; crossings: Crossing[]; paced: Crossing[] } {
  const announced: Announced = { ...prev };
  const crossings: Crossing[] = [];
  const paced: Crossing[] = [];

  for (const limit of limits) {
    const bands = BANDS[limit.kind];
    if (!bands) {
      continue;
    }

    const resetsAt = limit.resetsAt ?? "";
    // A new resetsAt means the block rolled over, so its bands re-arm.
    const entry = prev[limit.kind]?.resetsAt === resetsAt ? prev[limit.kind] : undefined;
    const prior = entry?.band ?? 0;
    announced[limit.kind] = entry ?? { band: 0, resetsAt };

    // Announce only the highest band crossed, and only once per block.
    const crossed = crossedBand(limit.percentUsed, bands);
    if (!crossed || crossed.threshold <= prior) {
      continue;
    }

    const reading = { ...limit, nowMs, overage };
    const crossing = {
      kind: limit.kind,
      threshold: crossed.threshold,
      percentUsed: limit.percentUsed,
      resetsAt: limit.resetsAt,
      message: crossed.message(reading),
    };

    // An on-pace band stays unannounced, so a later measurement warns if the pace turns.
    if (!crossed.exhausted && onPace(reading)) {
      if (crossed.threshold > (entry?.paced ?? 0)) {
        paced.push(crossing);
      }
      announced[limit.kind] = { band: prior, resetsAt, paced: crossed.threshold };
      continue;
    }

    announced[limit.kind] = { band: crossed.threshold, resetsAt };
    crossings.push(crossing);
  }

  return { announced, crossings, paced };
}
