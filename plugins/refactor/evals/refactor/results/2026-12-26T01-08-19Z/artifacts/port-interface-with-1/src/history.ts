import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

/** The on-disk line format. Existing session files use these keys, so they stay as they are. */
type Entry = { r: Message["role"]; t: string };

export class HistoryStore implements MessageStore {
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
    if (!existsSync(this.file(sessionId))) throw new SessionNotFound(`session not found: ${sessionId}`);
    const entries: Entry[] = readFileSync(this.file(sessionId), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const all = entries.map((e) => ({ role: e.r, content: e.t }));
    return opts.limit === undefined ? all : all.slice(Math.max(0, all.length - opts.limit));
  }
}

/**
 * The last `turns` turns, or none for a session that doesn't exist yet. A turn starts at a user
 * message and runs until the next one, so it can hold any number of messages. `load`'s `limit`
 * counts messages and can't express that, so this loads the whole session.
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
