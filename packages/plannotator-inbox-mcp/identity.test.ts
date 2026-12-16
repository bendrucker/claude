import { describe, expect, test } from "bun:test";
import { IdentityRewriter } from "./identity";
import type { JsonObject, JsonRpcMessage } from "./identity";

const IDENTITY = { session: "claude-ai", name: "Claude" };

const LIST: JsonRpcMessage = {
  jsonrpc: "2.0",
  id: 1,
  result: {
    tools: [
      {
        name: "send_message",
        inputSchema: {
          type: "object",
          properties: {
            body: { type: "string" },
            agent_session: { type: "string" },
            agent_name: { type: "string" },
            agent_host: { type: "string" },
          },
          required: ["body", "agent_session"],
        },
      },
      { name: "read_thread", inputSchema: { type: "object", properties: { agent_session: {} } } },
      {
        name: "resolve_message",
        inputSchema: { type: "object", properties: { message_id: {}, agent_session: {} } },
      },
      { name: "search", inputSchema: { type: "object", properties: { query: {} } } },
    ],
  },
};

function listed(): IdentityRewriter {
  const rewriter = new IdentityRewriter(IDENTITY);
  rewriter.toInbox({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  rewriter.toClient(structuredClone(LIST));
  return rewriter;
}

function call(rewriter: IdentityRewriter, name: string, args?: JsonObject) {
  const message = {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: args === undefined ? { name } : { name, arguments: args },
  };
  return rewriter.toInbox(message).params?.arguments;
}

describe("IdentityRewriter", () => {
  test("hides the identity fields from the listed schemas", () => {
    const rewriter = new IdentityRewriter(IDENTITY);
    rewriter.toInbox({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(rewriter.toClient(structuredClone(LIST)).result?.tools).toEqual([
      {
        name: "send_message",
        inputSchema: {
          type: "object",
          properties: { body: { type: "string" } },
          required: ["body"],
        },
      },
      { name: "read_thread", inputSchema: { type: "object", properties: {} } },
      { name: "resolve_message", inputSchema: { type: "object", properties: { message_id: {} } } },
      { name: "search", inputSchema: { type: "object", properties: { query: {} } } },
    ]);
  });

  test("leaves an answer to a request that wasn't tools/list alone", () => {
    const rewriter = new IdentityRewriter(IDENTITY);
    expect(rewriter.toClient(structuredClone(LIST))).toEqual(LIST);
    expect(rewriter.listed).toBe(false);
  });

  test("writes the pinned identity into a tool that declares it", () => {
    expect(call(listed(), "send_message", { body: "hi" })).toEqual({
      body: "hi",
      agent_session: "claude-ai",
      agent_name: "Claude",
    });
  });

  test("replaces a session or host the client names", () => {
    const args = call(listed(), "send_message", {
      body: "hi",
      agent_session: "claude-code:0b7c",
      agent_host: "claude-code",
      agent_name: "Claude Code",
    });
    expect(args).toEqual({ body: "hi", agent_session: "claude-ai", agent_name: "Claude" });
  });

  test("adds nothing to a tool whose schema has no identity fields", () => {
    expect(call(listed(), "search", { query: "plan" })).toEqual({ query: "plan" });
  });

  test("fills a call that carries no arguments", () => {
    expect(call(listed(), "read_thread")).toEqual({ agent_session: "claude-ai" });
  });

  test("gives resolve_message a session only with moved_to", () => {
    const rewriter = listed();
    expect(call(rewriter, "resolve_message", { message_id: "m1" })).toEqual({ message_id: "m1" });
    expect(call(rewriter, "resolve_message", { message_id: "m1", moved_to: "t2" })).toEqual({
      message_id: "m1",
      moved_to: "t2",
      agent_session: "claude-ai",
    });
  });

  test("refuses a session the Inbox would refuse", () => {
    expect(() => new IdentityRewriter({ session: "-flag", name: "Claude" })).toThrow();
    expect(() => new IdentityRewriter({ session: "claude-ai", name: " " })).toThrow();
  });
});
