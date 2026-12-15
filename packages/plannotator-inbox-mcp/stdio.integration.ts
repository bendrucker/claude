/**
 * Runs the wrapper against the real `plannotator inbox mcp` and a real Inbox
 * in a scratch data dir: a thread sent through one process is the same
 * agent's thread in the next, which a bare shim process is not.
 *
 *   bun test packages/plannotator-inbox-mcp/stdio.integration.ts
 *
 * Needs `plannotator` on PATH, or PLANNOTATOR_BIN naming it.
 */

import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SERVER = join(import.meta.dirname, "stdio.ts");
const bin = process.env.PLANNOTATOR_BIN ?? Bun.which("plannotator");
if (bin === null || bin === "") {
  throw new Error("plannotator is not on PATH; set PLANNOTATOR_BIN");
}

const root = mkdtempSync(join(tmpdir(), "plannotator-inbox-mcp-it-"));
const project = join(root, "project");
mkdirSync(project);
const env = {
  ...process.env,
  HOME: root,
  PLANNOTATOR_DATA_DIR: join(root, "data"),
  PLANNOTATOR_TEST_SANDBOX: "1",
  PLANNOTATOR_CWD: project,
  PLANNOTATOR_BIN: bin,
  INBOX_MCP_SESSION: "integration",
  INBOX_MCP_NAME: "Integration",
};

afterAll(async () => {
  await Bun.spawn([bin, "inbox", "stop"], { env, stdout: "ignore", stderr: "ignore" }).exited;
  await rm(root, { recursive: true, force: true });
});

const INIT = [
  {
    jsonrpc: "2.0",
    id: 0,
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "it", version: "0" },
    },
  },
  { jsonrpc: "2.0", method: "notifications/initialized" },
];

/** The result of the call with id 1, which each session makes after initializing. */
function callResult(responses: unknown[]) {
  for (const response of responses) {
    if (typeof response !== "object" || response === null) {
      continue;
    }
    if ("id" in response && response.id === 1 && "result" in response) {
      return response.result;
    }
  }
  return undefined;
}

async function session(command: string[], call: object) {
  const proc = Bun.spawn(command, {
    stdin: new TextEncoder().encode([...INIT, call].map((m) => `${JSON.stringify(m)}\n`).join("")),
    stdout: "pipe",
    stderr: "inherit",
    env,
  });
  const stdout = await new Response(proc.stdout).text();
  await proc.exited;
  return callResult(
    stdout
      .split("\n")
      .filter((line) => line !== "")
      .map((line) => {
        const response: unknown = JSON.parse(line);
        return response;
      }),
  );
}

const listMine = {
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: { name: "read_thread", arguments: { asked_by: "me" } },
};

describe("against a real Inbox", () => {
  test("a later process sees the thread an earlier one sent", async () => {
    const sent = await session([process.execPath, SERVER], {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "send_message",
        arguments: { body: "From the wrapper.", subject: "Wrapper identity" },
      },
    });
    expect(sent).toBeDefined();
    expect(sent).not.toMatchObject({ isError: true });

    const listed = await session([process.execPath, SERVER], listMine);
    expect(listed).toMatchObject({ structuredContent: { total: 1 } });
  }, 60_000);

  test("a bare shim process is a new agent with no threads", async () => {
    const listed = await session([bin, "inbox", "mcp"], listMine);
    expect(listed).toMatchObject({ structuredContent: { total: 0 } });
  }, 60_000);
});
