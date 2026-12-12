#!/usr/bin/env bun
/**
 * The Plannotator Inbox's stdio MCP server, `plannotator inbox mcp`, with
 * every call pinned to one agent identity (identity.ts).
 *
 * tailgate spawns this as a child process and owns OAuth, audience validation
 * and per-identity policy. The shim it wraps reaches the Inbox on loopback, so
 * the Inbox's own boundary for `/mcp` holds. stdout carries only JSON-RPC;
 * diagnostics, the shim's included, go to stderr, which tailgate logs.
 */

import { type Identity, IdentityRewriter, type JsonRpcMessage } from "./identity";

/** The id of this process's own tools/list; a client id never has this prefix. */
const OWN_LIST_ID = "plannotator-inbox-mcp:tools/list";

export function identityFromEnv(env: Record<string, string | undefined>): Identity {
  return {
    session: env.INBOX_MCP_SESSION || "claude-ai",
    name: env.INBOX_MCP_NAME || "Claude",
  };
}

async function* lines(stream: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let pending = "";
  for await (const chunk of stream) {
    pending += decoder.decode(chunk, { stream: true });
    let newline: number;
    while ((newline = pending.indexOf("\n")) !== -1) {
      yield pending.slice(0, newline);
      pending = pending.slice(newline + 1);
    }
  }
  pending += decoder.decode();
  if (pending) yield pending;
}

/** Applies `rewrite` to a JSON-RPC line, a batch included; a line that isn't JSON passes unchanged. */
function rewriteLine(line: string, rewrite: (message: JsonRpcMessage) => JsonRpcMessage): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return line;
  }
  const messages = (Array.isArray(parsed) ? parsed : [parsed]) as JsonRpcMessage[];
  const out = messages.map((m) => rewrite(m));
  return JSON.stringify(Array.isArray(parsed) ? out : out[0]);
}

/** The JSON-RPC messages on a line, or none when it isn't JSON. */
function parseMessages(line: string): JsonRpcMessage[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    // A line that isn't JSON holds no call; rewriteLine passes it through.
    return [];
  }
  return (Array.isArray(parsed) ? parsed : [parsed]) as JsonRpcMessage[];
}

function isToolCall(line: string): boolean {
  return parseMessages(line).some((m) => m?.method === "tools/call");
}

export async function run(env: Record<string, string | undefined> = process.env): Promise<number> {
  const rewriter = new IdentityRewriter(identityFromEnv(env));
  const child = Bun.spawn([env.PLANNOTATOR_BIN || "plannotator", "inbox", "mcp"], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "inherit",
    env,
  });
  const toInbox = (line: string) => {
    child.stdin.write(`${line}\n`);
    child.stdin.flush();
  };

  // A call that arrives before the client listed tools (a reconnect reusing
  // its cached list) waits for this process's own list, so its fill matches
  // the schemas the Inbox enforces.
  let ownList: { resolve: () => void; promise: Promise<void> } | null = null;
  const ensureListed = (): Promise<void> => {
    if (rewriter.listed) return Promise.resolve();
    if (!ownList) {
      const { promise, resolve } = Promise.withResolvers<void>();
      ownList = { promise, resolve };
      toInbox(JSON.stringify({ jsonrpc: "2.0", id: OWN_LIST_ID, method: "tools/list" }));
    }
    return ownList.promise;
  };

  const fromInbox = (async () => {
    for await (const line of lines(child.stdout)) {
      if (!line.trim()) continue;
      let own = false;
      const rewritten = rewriteLine(line, (message) => {
        if (message.id !== OWN_LIST_ID) return rewriter.toClient(message);
        own = true;
        rewriter.readToolList(message);
        return message;
      });
      if (own) {
        // A failed own list still releases the call; it then goes unfilled.
        ownList?.resolve();
        continue;
      }
      process.stdout.write(`${rewritten}\n`);
    }
    ownList?.resolve();
  })();

  for await (const line of lines(Bun.stdin.stream())) {
    if (!line.trim()) continue;
    if (isToolCall(line)) await ensureListed();
    toInbox(rewriteLine(line, (message) => rewriter.toInbox(message)));
  }
  child.stdin.end();
  const code = await child.exited;
  await fromInbox;
  return code;
}

if (import.meta.main) process.exit(await run());
