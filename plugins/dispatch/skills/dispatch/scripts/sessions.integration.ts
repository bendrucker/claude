import { afterEach, describe, expect, test } from "bun:test";
import { z } from "zod";
import { openTab } from "./launch";
import { spawnRunner } from "./runner";
import { resolveRexSession } from "./sessions";

// Runs the real rex against this machine's server, in a session the test creates and kills.
const LABEL = `dispatch-upsert-${process.pid}`;

afterEach(async () => {
  await spawnRunner(["rex", "session", "kill", LABEL]);
});

describe.skipIf(process.env.GITHUB_ACTIONS === "true")("resolveRexSession against Rex", () => {
  test("creates a session for an unknown label, then reuses it", async () => {
    const missing = await resolveRexSession(spawnRunner, [], LABEL);
    expect(missing).toEqual({ id: null, label: LABEL, created: true });

    const target = await openTab(spawnRunner, [], missing, "Probe", [], ["sleep", "30"], null);
    expect(target).toMatch(/^block:/);
    expect(missing.id).toMatch(/^session:/);

    const found = await resolveRexSession(spawnRunner, [], LABEL);
    expect(found).toEqual({ id: missing.id, label: LABEL, created: false });

    const again = await openTab(spawnRunner, [], found, "Second", [], ["sleep", "30"], null);
    expect(again).toMatch(/^block:/);
    const inspected = await spawnRunner(["rex", "session", "inspect", LABEL, "--json"]);
    const { windows } = z
      .object({ windows: z.array(z.unknown()) })
      .parse(JSON.parse(inspected.stdout));
    expect(windows).toHaveLength(2);
  });

  test("refuses an unknown session ID", async () => {
    const id = "session:00000000-0000-7000-8000-000000000000";
    const failure = await resolveRexSession(spawnRunner, [], id).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    expect(String(failure)).toMatch(/not found/);
  });
});
