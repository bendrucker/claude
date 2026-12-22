import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

/** On-disk line format, unchanged from the original HistoryStore so existing session files keep working. */
type Entry = { r: Message["role"]; t: string };

/** agentkit MessageStore backed by one JSONL file per session under `dir`. */
export class FileMessageStore implements MessageStore {
  constructor(private dir = "data/history") {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  async append(sessionId: string, messages: Message[]): Promise<void> {
    if (messages.length === 0) return;
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n");
    appendFileSync(this.file(sessionId), lines.join(""));
  }

  async load(sessionId: string, opts: { limit?: number } = {}): Promise<Message[]> {
    if (!existsSync(this.file(sessionId))) throw new SessionNotFound(sessionId);
    const all: Message[] = readFileSync(this.file(sessionId), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l) as Entry)
      .map((e) => ({ role: e.r, content: e.t }));
    const { limit } = opts;
    if (limit === undefined) return all;
    return limit <= 0 ? [] : all.slice(-limit);
  }
}

/**
 * The last `turns` turns of a session. A turn starts at a user message and runs until the next one.
 * An unknown session has no history. This is the caller-side adapter that keeps the old
 * HistoryStore.recent() semantics, since MessageStore's `limit` counts messages, not turns.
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
