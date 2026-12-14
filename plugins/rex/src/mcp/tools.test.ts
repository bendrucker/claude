import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, test } from "bun:test";
import { z } from "zod";
import type { Pane } from "./rex";
import { MAX_READ_BYTES, registerTools, tail } from "./tools";
import type { RexClient } from "./tools";
import type { JsonObject } from "../../../../packages/decode/index";

const BLOCK = "block:01a25bdd-3112-7ad0-aa4d-3d620f65a854";

const PANE: Pane = {
  session: "claude",
  tab: "Claude Code",
  block_id: BLOCK,
  label: "shell",
  program: "claude",
  cwd: "/Users/ben/src/bendrucker/claude",
  agent: { state: "done", kind: null, msg: null },
};

function fakeClient(output = ""): RexClient & { captured: string[] } {
  const captured: string[] = [];
  return {
    captured,
    listPanes: () => Promise.resolve([PANE]),
    capture: (block) => {
      captured.push(block);
      return Promise.resolve(output);
    },
  };
}

async function connect(client: RexClient): Promise<Client> {
  const server = new McpServer({ name: "rex.test", version: "0" });
  registerTools(server, client);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const mcp = new Client({ name: "tools.test", version: "0" });
  await Promise.all([mcp.connect(clientTransport), server.connect(serverTransport)]);
  return mcp;
}

const TextResult = z.object({
  isError: z.boolean().optional(),
  content: z.array(z.object({ type: z.literal("text"), text: z.string() })),
});

async function call(mcp: Client, name: string, args: JsonObject = {}) {
  return TextResult.parse(await mcp.callTool({ name, arguments: args }));
}

describe("tool surface", () => {
  // This server is the read-only upstream. A write tool showing up here would
  // reach claude.ai under the read-only connector's grant.
  test("registers only read-only tools", async () => {
    const { tools } = await (await connect(fakeClient())).listTools();
    expect(tools.map((t) => [t.name, t.annotations?.readOnlyHint])).toEqual([
      ["list_panes", true],
      ["read_pane", true],
    ]);
  });
});

describe("list_panes", () => {
  test("returns the panes as JSON", async () => {
    const result = await call(await connect(fakeClient()), "list_panes");
    expect(JSON.parse(result.content[0]?.text ?? "")).toEqual([PANE]);
  });
});

describe("read_pane", () => {
  test("returns the requested tail", async () => {
    const client = fakeClient("one\ntwo\nthree\nfour\n");
    const result = await call(await connect(client), "read_pane", { block_id: BLOCK, lines: 2 });
    expect(result.content[0]?.text).toBe("three\nfour");
    expect(client.captured).toEqual([BLOCK]);
  });

  test.each([
    ["a flag", "--help"],
    ["a short ID", "block:01a25bdd"],
    ["a session ID", "session:01a25bdd-3112-7a14-900d-f8ea87cf8b29"],
  ])("rejects %s before calling rex", async (_name, block_id) => {
    const client = fakeClient();
    const result = await call(await connect(client), "read_pane", { block_id });
    expect(result.isError).toBe(true);
    expect(client.captured).toEqual([]);
  });

  test("rejects a line count past the cap", async () => {
    const client = fakeClient();
    const result = await call(await connect(client), "read_pane", { block_id: BLOCK, lines: 401 });
    expect(result.isError).toBe(true);
    expect(client.captured).toEqual([]);
  });
});

describe("tail", () => {
  test("ignores trailing blank lines", () => {
    expect(tail("a\nb\n\n\n", 1)).toBe("b");
  });

  test("drops whole lines from the front to fit the byte cap", () => {
    expect(tail("aaaa\nbbbb\ncccc", 10, 9)).toBe("bbbb\ncccc");
  });

  test("cuts a single oversized line to its last bytes", () => {
    expect(tail("x".repeat(MAX_READ_BYTES + 100), 1)).toHaveLength(MAX_READ_BYTES);
  });

  // A cut inside a multi-byte character would otherwise leave a replacement character.
  test("never starts on a partial character", () => {
    expect(tail("é".repeat(10), 1, 5)).toBe("éé");
  });
});
