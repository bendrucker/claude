#!/usr/bin/env bun
/**
 * Stands in for `plannotator inbox mcp`: lists two tools shaped like the
 * Inbox's and answers each call with the arguments it received.
 */

const TOOLS = [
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
      additionalProperties: false,
    },
  },
  {
    name: "search",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string" } },
      additionalProperties: false,
    },
  },
];

const decoder = new TextDecoder();
let pending = "";
for await (const chunk of Bun.stdin.stream()) {
  pending += decoder.decode(chunk, { stream: true });
  let newline: number;
  while ((newline = pending.indexOf("\n")) !== -1) {
    const line = pending.slice(0, newline);
    pending = pending.slice(newline + 1);
    const message = JSON.parse(line);
    if (message.id == null) continue;
    const result =
      message.method === "tools/list"
        ? { tools: TOOLS }
        : { structuredContent: { received: message.params?.arguments ?? null } };
    process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: message.id, result })}\n`);
  }
}
