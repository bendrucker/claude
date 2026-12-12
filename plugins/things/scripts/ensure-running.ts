import { $ } from "bun";

const BUNDLE_ID = "com.culturedcode.ThingsMac";
const LAUNCH_POLL_MS = 250;
const LAUNCH_TIMEOUT_MS = 15_000;

/** Reads the process list without sending Things an event, which would launch it. */
async function isRunning(): Promise<boolean> {
  const result =
    await $`osascript -l JavaScript -e ${`Application("${BUNDLE_ID}").running()`}`.quiet();
  return result.stdout.toString().trim() === "true";
}

async function waitForLaunch(deadline: number): Promise<boolean> {
  if (await isRunning()) return true;
  if (Date.now() >= deadline) return false;
  await Bun.sleep(LAUNCH_POLL_MS);
  return waitForLaunch(deadline);
}

/**
 * Launches Things behind the frontmost app when it is not already running.
 * An Apple Event sent to a closed app launches it in front and steals focus.
 */
export async function ensureThingsRunning(): Promise<void> {
  try {
    if (await isRunning()) return;
    await $`open -g -b ${BUNDLE_ID}`.quiet();
    if (await waitForLaunch(Date.now() + LAUNCH_TIMEOUT_MS)) return;
  } catch (error) {
    throw new Error(
      `Things 3 is not available. Ensure it is installed and can be launched. (${error instanceof Error ? error.message : String(error)})`,
      { cause: error },
    );
  }
  throw new Error(`Things 3 did not finish launching within ${LAUNCH_TIMEOUT_MS / 1000}s`);
}
