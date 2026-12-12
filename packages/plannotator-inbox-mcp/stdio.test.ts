import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { chmod, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SERVER = join(import.meta.dirname, "stdio.ts");
const FAKE = join(import.meta.dirname, "fixtures", "fake-shim.ts");

const dir = mkdtempSync(join(tmpdir(), "plannotator-inbox-mcp-"));
const bin = join(dir, "plannotator");
await Bun.write(bin, `#!/bin/sh\nexec "${process.execPath}" "${FAKE}"\n`);
await chmod(bin, 0o755);
afterAll(() => rm(dir, { recursive: true, force: true }));

interface Response {
  id: number;
  result: {
    tools: { inputSchema: { properties: object } }[];
    structuredContent: { received: Record<string, unknown> };
  };
}

async function drive(messages: object[]) {
  const proc = Bun.spawn([process.execPath, SERVER], {
    stdin: new TextEncoder().encode(messages.map((m) => `${JSON.stringify(m)}\n`).join("")),
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...process.env,
      PLANNOTATOR_BIN: bin,
      INBOX_MCP_SESSION: "duet",
      INBOX_MCP_NAME: "Claude Duet",
    },
  });
  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  const responses = stdout
    .split("\n")
    .filter(Boolean)
    .map((line): Response => {
      const parsed: unknown = JSON.parse(line);
      return parsed as Response;
    });
  return { responses, stderr, exitCode: await proc.exited };
}

const send = {
  jsonrpc: "2.0",
  id: 2,
  method: "tools/call",
  params: { name: "send_message", arguments: { body: "hi", agent_session: "other" } },
};

describe("stdio wrapper", () => {
  test("pins calls after the client lists tools", async () => {
    const { responses, stderr, exitCode } = await drive([
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      send,
    ]);
    expect({ exitCode, stderr }).toEqual({ exitCode: 0, stderr: "" });
    expect(responses.map((r) => r.id)).toEqual([1, 2]);
    expect(Object.keys(responses[0]!.result.tools[0]!.inputSchema.properties)).toEqual(["body"]);
    expect(responses[1]!.result.structuredContent.received).toEqual({
      body: "hi",
      agent_session: "duet",
      agent_name: "Claude Duet",
    });
  });

  // A client reconnecting with a cached tool list calls without listing.
  test("lists tools itself for a call that comes first, and keeps that list", async () => {
    const { responses, stderr, exitCode } = await drive([
      send,
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "search", arguments: { query: "x" } },
      },
    ]);
    expect({ exitCode, stderr }).toEqual({ exitCode: 0, stderr: "" });
    expect(responses.map((r) => r.id)).toEqual([2, 3]);
    expect(responses[0]!.result.structuredContent.received.agent_session).toBe("duet");
    expect(responses[1]!.result.structuredContent.received).toEqual({ query: "x" });
  });
});
