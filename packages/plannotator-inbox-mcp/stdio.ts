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

import { IdentityRewriter, isJsonRpcMessage } from "./identity";
import type { Identity, JsonRpcMessage } from "./identity";

/** The id of this process's own tools/list; a client id never has this prefix. */
const OWN_LIST_ID = "plannotator-inbox-mcp:tools/list";

type Env = Record<string, string | undefined>;

/** An environment setting, with `fallback` for one that is unset or empty. */
function setting(env: Env, name: string, fallback: string): string {
  const value = env[name];
  return value === undefined || value === "" ? fallback : value;
}

export function identityFromEnv(env: Env): Identity {
  return {
    session: setting(env, "INBOX_MCP_SESSION", "claude-ai"),
    name: setting(env, "INBOX_MCP_NAME", "Claude"),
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
  if (pending !== "") {
    yield pending;
  }
}

/** The values on a JSON-RPC line, or `undefined` for a line that isn't JSON. */
interface ParsedLine {
  batch: boolean;
  values: unknown[];
}

function parseLine(line: string): ParsedLine | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    // Not JSON-RPC: the caller passes the line through untouched.
    return undefined;
  }
  return Array.isArray(parsed)
    ? { batch: true, values: parsed }
    : { batch: false, values: [parsed] };
}

/**
 * Applies `rewrite` to each JSON-RPC message on a line, a batch included.
 * A line that isn't JSON, and anything on it that isn't a message, passes unchanged.
 */
function rewriteLine(line: string, rewrite: (message: JsonRpcMessage) => JsonRpcMessage): string {
  const parsed = parseLine(line);
  if (parsed === undefined) {
    return line;
  }
  const values = parsed.values.map((value) => (isJsonRpcMessage(value) ? rewrite(value) : value));
  return JSON.stringify(parsed.batch ? values : values[0]);
}

function isToolCall(line: string): boolean {
  const values = parseLine(line)?.values ?? [];
  return values.some((value) => isJsonRpcMessage(value) && value.method === "tools/call");
}

/** This process's own tools/list answer, when `line` is that answer. */
function ownListAnswer(line: string): JsonRpcMessage | undefined {
  const parsed = parseLine(line);
  const [value] = parsed?.batch === false ? parsed.values : [];
  return isJsonRpcMessage(value) && value.id === OWN_LIST_ID ? value : undefined;
}

export async function run(env: Env = process.env): Promise<number> {
  const rewriter = new IdentityRewriter(identityFromEnv(env));
  const child = Bun.spawn([setting(env, "PLANNOTATOR_BIN", "plannotator"), "inbox", "mcp"], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "inherit",
    env,
  });
  const toInbox = (line: string) => {
    // Once the shim is gone, the run ends with its exit code; nothing more is sent.
    if (child.exitCode !== null) {
      return;
    }
    void child.stdin.write(`${line}\n`);
    void child.stdin.flush();
  };

  // A call that arrives before the client listed tools (a reconnect reusing
  // its cached list) waits for this process's own list, so its fill matches
  // the schemas the Inbox enforces.
  const ownList = Promise.withResolvers<void>();
  let ownListSent = false;
  const ensureListed = (): Promise<void> => {
    if (rewriter.listed) {
      return Promise.resolve();
    }
    if (!ownListSent) {
      ownListSent = true;
      toInbox(JSON.stringify({ jsonrpc: "2.0", id: OWN_LIST_ID, method: "tools/list" }));
    }
    return ownList.promise;
  };

  const fromInbox = (async () => {
    for await (const line of lines(child.stdout)) {
      if (line.trim() === "") {
        continue;
      }
      const own = ownListAnswer(line);
      if (own !== undefined) {
        rewriter.readToolList(own);
        // A failed own list still releases the call; it then goes unfilled.
        ownList.resolve();
        continue;
      }
      process.stdout.write(`${rewriteLine(line, (message) => rewriter.toClient(message))}\n`);
    }
    ownList.resolve();
  })();

  const fromClient = (async () => {
    for await (const line of lines(Bun.stdin.stream())) {
      if (line.trim() === "") {
        continue;
      }
      if (isToolCall(line)) {
        await ensureListed();
      }
      toInbox(rewriteLine(line, (message) => rewriter.toInbox(message)));
    }
    if (child.exitCode === null) {
      void child.stdin.end();
    }
    return child.exited;
  })();

  const code = await Promise.race([fromClient, child.exited]);
  await fromInbox;
  return code;
}

if (import.meta.main) {
  process.exit(await run());
}
