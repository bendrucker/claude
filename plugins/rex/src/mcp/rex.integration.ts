/**
 * Runs against the Rex server on this machine, read-only: it lists panes and
 * captures one, and sends no input. Needs a running Rex server with at least
 * one terminal pane, so it stays out of the default test run and skips where
 * no rex binary is installed, as in CI.
 *
 *   REX_BIN="/Applications/.../rex" bun test ./plugins/rex/src/mcp/rex.integration.ts
 */
import { describe, expect, test } from "bun:test";
import { capturePane, listPanes, spawnRex } from "./rex";

const bin = process.env.REX_BIN ?? "rex";
const ready = Bun.which(bin) !== null;
const exec = spawnRex(bin);

describe.skipIf(!ready)("rex CLI", () => {
  test("lists terminal panes in the shape the schemas expect", async () => {
    const panes = await listPanes(exec);
    expect(panes.length).toBeGreaterThan(0);
    for (const pane of panes) {
      expect(pane.block_id).toMatch(/^block:[0-9a-f-]{36}$/);
      expect(pane.session).not.toBe("");
    }
    // A pane with no foreground program means `block call process` stopped parsing.
    expect(panes.some((pane) => pane.program !== null)).toBe(true);
  });

  test("captures a pane's scrollback", async () => {
    const [pane] = await listPanes(exec);
    if (!pane) {
      throw new Error("no panes");
    }
    expect(typeof (await capturePane(exec, pane.block_id))).toBe("string");
  });

  test("fails a capture of an unknown block", () => {
    expect(capturePane(exec, "block:00000000-0000-0000-0000-000000000000")).rejects.toThrow(
      /exited/,
    );
  });
});
