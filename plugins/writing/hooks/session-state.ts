import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

// Session-scoped repeat suppression: a context-tier rule that already fired
// recently in this session gets muted instead of re-injected. The state is one
// small JSON file per session in the OS temp dir, so it disappears with the
// machine's temp cleanup and needs no explicit lifecycle.
export const SUPPRESS_WINDOW_MS = 5 * 60 * 1000;

const SessionState = z.record(z.string(), z.number());
export type SessionState = z.infer<typeof SessionState>;

function statePath(sessionId: string): string {
  const safe = sessionId.replaceAll(/[^\w-]/g, "");
  return join(process.env.TMPDIR ?? tmpdir(), `writing-hooks-${safe}.json`);
}

async function readState(sessionId: string): Promise<SessionState> {
  try {
    const file = Bun.file(statePath(sessionId));
    if (!(await file.exists())) {
      return {};
    }
    const parsed = SessionState.safeParse(await file.json());
    return parsed.success ? parsed.data : {};
  } catch {
    // A missing or corrupt state file must not fail the hook. Start from no suppressions.
    return {};
  }
}

export async function recentlyFired(
  sessionId: string,
  check: string,
  now: number,
): Promise<boolean> {
  const state = await readState(sessionId);
  const last = state[check];
  return typeof last === "number" && now - last < SUPPRESS_WINDOW_MS;
}

export async function recordFired(sessionId: string, check: string, now: number): Promise<void> {
  try {
    const state = await readState(sessionId);
    state[check] = now;
    await Bun.write(statePath(sessionId), JSON.stringify(state));
  } catch {
    // State is an optimization. A failed write must not break the hook.
  }
}
