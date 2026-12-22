import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

export type Role = Message["role"];
/** On-disk line format. Existing files under data/history/ use these short keys; keep them. */
type Entry = { r: Role; t: string };

/** File-backed agentkit MessageStore. One JSONL file per session, same format the old HistoryStore wrote. */
export class FileMessageStore implements MessageStore {
  constructor(private dir = "data/history") {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  async append(sessionId: string, messages: Message[]): Promise<void> {
    if (messages.length === 0) return;
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n").join("");
    appendFileSync(this.file(sessionId), lines);
  }

  /** The most recent `limit` messages (all if omitted), oldest first. Throws SessionNotFound for an unknown session. */
  async load(sessionId: string, opts?: { limit?: number }): Promise<Message[]> {
    if (!existsSync(this.file(sessionId))) throw new SessionNotFound(sessionId);
    const all = readFileSync(this.file(sessionId), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l) as Entry)
      .map((e): Message => ({ role: e.r, content: e.t }));
    const limit = opts?.limit;
    return limit === undefined ? all : limit <= 0 ? [] : all.slice(-limit);
  }
}

/**
 * The last `turns` turns of a session. A turn starts at a user message and runs until the next one.
 * An unknown session yields []. MessageStore's `limit` counts messages, not turns, so this loads the
 * whole session and windows by turn, the same way the old HistoryStore.recent did.
 */
export async function recentTurns(store: MessageStore, sessionId: string, turns: number): Promise<Message[]> {
  let all: Message[];
  try {
    all = await store.load(sessionId);
  } catch (e) {
    if (e instanceof SessionNotFound) return [];
    throw e;
  }
  const starts = all.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const from = starts.length > turns ? starts[starts.length - turns] : 0;
  return all.slice(from);
}

/**
 * @deprecated Pre-agentkit store, kept only as the oracle for the parity harness. Delete at cutover.
 */
export class HistoryStore {
  constructor(private dir = "data/history") {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  add(id: string, role: Role, text: string) {
    appendFileSync(this.file(id), JSON.stringify({ r: role, t: text } satisfies Entry) + "\n");
  }

  /** The last `turns` turns. A turn starts at a user message and runs until the next one. */
  recent(id: string, turns: number): { role: Role; text: string }[] {
    if (!existsSync(this.file(id))) return [];
    const all: Entry[] = readFileSync(this.file(id), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const starts = all.flatMap((e, i) => (e.r === "user" ? [i] : []));
    const from = starts.length > turns ? starts[starts.length - turns] : 0;
    return all.slice(from).map((e) => ({ role: e.r, text: e.t }));
  }
}
