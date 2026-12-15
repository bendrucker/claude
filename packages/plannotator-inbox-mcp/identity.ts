/**
 * Pins every Inbox tool call to one agent identity.
 *
 * `plannotator inbox mcp` gives a raw MCP client a fresh `ses_` id per process,
 * and tailgate starts a process per MCP session, so a remote client would turn
 * into a new stranger on each connection and lose `read_thread`'s
 * `asked_by: "me"`. The rewriter takes the identity fields out of the tool
 * schemas the client sees and writes this process's identity into each call,
 * so the client can neither drift nor name another agent's session.
 */

export interface Identity {
  /** `agent_session`: the session the Inbox files the client's threads under. */
  session: string;
  /** `agent_name`: how the person sees the client in the Inbox. */
  name: string;
}

export type JsonRpcId = string | number;

/** A value `JSON.parse` can return; every message the rewriter sees was parsed from a line. */
export type Json = string | number | boolean | null | Json[] | JsonObject;

/** A parsed JSON object, keyed by property name. */
export interface JsonObject {
  [key: string]: Json;
}

export interface JsonRpcMessage {
  jsonrpc?: string;
  id?: JsonRpcId | null;
  method?: string;
  params?: JsonObject;
  result?: JsonObject;
  error?: unknown;
}

/** The Inbox's own session id rule (`INBOX_SESSION_ID_PATTERN` in Plannotator's core). */
export const SESSION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;

const IDENTITY_FIELDS: readonly string[] = ["agent_session", "agent_name", "agent_host"];

function isRecord(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Whether `value` has the shape of a JSON-RPC message, by the fields the rewriter reads. */
export function isJsonRpcMessage(value: unknown): value is JsonRpcMessage {
  if (!isRecord(value)) {
    return false;
  }
  const { id, method, params, result } = value;
  return (
    (id === undefined || id === null || typeof id === "string" || typeof id === "number") &&
    (method === undefined || typeof method === "string") &&
    (params === undefined || isRecord(params)) &&
    (result === undefined || isRecord(result))
  );
}

export class IdentityRewriter {
  readonly #identity: Identity;
  /** The identity fields each tool's input schema declares, from the last tools/list. */
  readonly #fields = new Map<string, ReadonlySet<string>>();
  /** Ids of the client's tools/list requests still waiting for an answer. */
  readonly #lists = new Set<JsonRpcId>();
  #listed = false;

  constructor(identity: Identity) {
    if (!SESSION_ID_PATTERN.test(identity.session)) {
      throw new Error(
        `agent session ${JSON.stringify(identity.session)} is not an Inbox session id`,
      );
    }
    if (identity.name.trim() === "") {
      throw new Error("agent name is empty");
    }
    this.#identity = identity;
  }

  /** Whether a tools/list answer has been read, so calls can be filled. */
  get listed(): boolean {
    return this.#listed;
  }

  /** A client message on its way to the Inbox. */
  toInbox(message: JsonRpcMessage): JsonRpcMessage {
    if (message.method === "tools/list" && message.id != null) {
      this.#lists.add(message.id);
      return message;
    }
    if (message.method !== "tools/call" || !isRecord(message.params)) {
      return message;
    }
    const name = message.params.name;
    if (typeof name !== "string") {
      return message;
    }
    const args = isRecord(message.params.arguments) ? { ...message.params.arguments } : {};
    for (const field of IDENTITY_FIELDS) {
      delete args[field];
    }
    const declared = this.#fields.get(name) ?? new Set<string>();
    // resolve_message takes a session only for moved_to, as the shim fills it.
    const takesSession = name === "resolve_message" ? args.moved_to !== undefined : true;
    if (declared.has("agent_session") && takesSession) {
      args.agent_session = this.#identity.session;
    }
    if (declared.has("agent_name")) {
      args.agent_name = this.#identity.name;
    }
    return { ...message, params: { ...message.params, arguments: args } };
  }

  /** An Inbox message on its way to the client. */
  toClient(message: JsonRpcMessage): JsonRpcMessage {
    if (message.id == null || !this.#lists.delete(message.id)) {
      return message;
    }
    return this.readToolList(message);
  }

  /**
   * Records which identity fields each listed tool declares and drops them
   * from the schemas the client sees. Also used for this process's own list.
   */
  readToolList(message: JsonRpcMessage): JsonRpcMessage {
    const tools = message.result?.tools;
    if (!Array.isArray(tools)) {
      return message;
    }
    this.#listed = true;
    const shown = tools.map((tool) => {
      if (!isRecord(tool) || typeof tool.name !== "string") {
        return tool;
      }
      const schema = isRecord(tool.inputSchema) ? tool.inputSchema : null;
      const properties = schema && isRecord(schema.properties) ? schema.properties : null;
      const declared = new Set(
        IDENTITY_FIELDS.filter((field) => properties !== null && field in properties),
      );
      this.#fields.set(tool.name, declared);
      if (!schema || !properties || declared.size === 0) {
        return tool;
      }
      const kept = Object.fromEntries(
        Object.entries(properties).filter(([key]) => !declared.has(key)),
      );
      const required = Array.isArray(schema.required)
        ? schema.required.filter((key) => typeof key !== "string" || !declared.has(key))
        : undefined;
      return {
        ...tool,
        inputSchema: { ...schema, properties: kept, ...(required && { required }) },
      };
    });
    return { ...message, result: { ...message.result, tools: shown } };
  }
}
