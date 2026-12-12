import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { z } from "zod";

const SERVER = join(import.meta.dirname, "stdio.ts");

const HANDSHAKE = [
  {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "stdio.test", version: "0" },
    },
  },
  { jsonrpc: "2.0", method: "notifications/initialized" },
  { jsonrpc: "2.0", id: 2, method: "tools/list" },
  // Rejected by the schema, so it never reaches rex.
  {
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: { name: "read_pane", arguments: { block_id: "--help" } },
  },
];

/**
 * Drives the server the way tailgate does. `REX_BIN` points at a path that
 * doesn't exist, so a call that slipped past validation fails instead of
 * reaching a Rex server on this machine.
 */
async function handshake() {
  const proc = Bun.spawn([process.execPath, SERVER], {
    stdin: new TextEncoder().encode(HANDSHAKE.map((m) => `${JSON.stringify(m)}\n`).join("")),
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, REX_BIN: "/nonexistent/rex" },
  });
  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  return { lines: stdout.split("\n").filter(Boolean), stderr, exitCode: await proc.exited };
}

const RpcResponse = z.looseObject({
  id: z.number(),
  result: z.looseObject({
    isError: z.boolean().optional(),
    tools: z.array(z.looseObject({ name: z.string() })).optional(),
  }),
});

const result = await handshake();
const responses = result.lines.map((line) => RpcResponse.parse(JSON.parse(line)));
const responseTo = (id: number) => responses.find((r) => r.id === id)?.result;

describe("stdio server", () => {
  test("exits cleanly when stdin closes", () => {
    expect(result.exitCode).toBe(0);
  });

  // A stray stdout write desynchronizes the client's JSON-RPC framing.
  test("writes nothing but JSON-RPC to stdout", () => {
    expect(result.lines).toHaveLength(HANDSHAKE.length - 1);
  });

  test("keeps startup stderr quiet", () => {
    expect(result.stderr).toBe("");
  });

  test("advertises the read-only tools", () => {
    expect(responseTo(2)?.tools?.map((tool) => tool.name)).toEqual(["list_panes", "read_pane"]);
  });

  test("rejects a block ID that would reach rex as a flag", () => {
    expect(responseTo(3)?.isError).toBe(true);
  });
});
