/**
 * A URL handed to Things in the background returns before Things applies it,
 * so these helpers poll the database until the change shows up.
 */

export const LANDING_POLL_MS = 100;

/** Covers a cold launch, which `open -g` triggers when Things is closed. */
export const LANDING_TIMEOUT_MS = 10_000;

export type Sleep = (ms: number) => Promise<void>;

export async function waitFor<T>(
  probe: () => T | null,
  sleep: Sleep,
  timeoutMs: number = LANDING_TIMEOUT_MS,
): Promise<T | null> {
  const value = probe();
  if (value !== null || timeoutMs <= 0) return value;
  await sleep(LANDING_POLL_MS);
  return waitFor(probe, sleep, timeoutMs - LANDING_POLL_MS);
}

/** Ids whose modification time moved past the one recorded before the write. */
export function changedIds(
  ids: string[],
  before: Map<string, number | null>,
  after: Map<string, number | null>,
): string[] {
  return ids.filter((id) => {
    const now = after.get(id);
    if (now === undefined || now === null) return false;
    const then = before.get(id);
    return then === undefined || then === null || now > then;
  });
}
