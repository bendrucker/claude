import { describe, expect, test } from "bun:test";
import { join } from "node:path";

const SERVER = join(import.meta.dirname, "stdio.ts");
// Executable, so it stands in for the CLI; it ignores the `inbox mcp` arguments.
const FAKE = join(import.meta.dirname, "fixtures", "fake-shim.ts");

async function drive(messages: object[]) {
  const proc = Bun.spawn([process.execPath, SERVER], {
    stdin: new TextEncoder().encode(messages.map((m) => `${JSON.stringify(m)}\n`).join("")),
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...process.env,
      PLANNOTATOR_BIN: FAKE,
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
    .filter((line) => line !== "")
    .map((line) => {
      const response: unknown = JSON.parse(line);
      return response;
    });
  return { responses, stderr, exitCode: await proc.exited };
}

const send = {
  jsonrpc: "2.0",
  id: 2,
  method: "tools/call",
  params: { name: "send_message", arguments: { body: "hi", agent_session: "other" } },
};

function received(id: number, args: object) {
  return { jsonrpc: "2.0", id, result: { structuredContent: { received: args } } };
}

const search = {
  name: "search",
  inputSchema: {
    type: "object",
    properties: { query: { type: "string" } },
    additionalProperties: false,
  },
};

describe("stdio wrapper", () => {
  test("pins calls after the client lists tools", async () => {
    const { responses, stderr, exitCode } = await drive([
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      send,
    ]);
    expect({ exitCode, stderr }).toEqual({ exitCode: 0, stderr: "" });
    expect(responses).toEqual([
      {
        jsonrpc: "2.0",
        id: 1,
        result: {
          tools: [
            {
              name: "send_message",
              inputSchema: {
                type: "object",
                properties: { body: { type: "string" } },
                required: ["body"],
                additionalProperties: false,
              },
            },
            search,
          ],
        },
      },
      received(2, { body: "hi", agent_session: "duet", agent_name: "Claude Duet" }),
    ]);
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
    expect(responses).toEqual([
      received(2, { body: "hi", agent_session: "duet", agent_name: "Claude Duet" }),
      received(3, { query: "x" }),
    ]);
  });
});
