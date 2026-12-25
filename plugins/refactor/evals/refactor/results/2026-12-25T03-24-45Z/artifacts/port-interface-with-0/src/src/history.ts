import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

/** On-disk line format. Existing session files use it, so it differs from `Message`. */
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
    if (!existsSync(this.file(sessionId))) throw new SessionNotFound(sessionId);
    const all: Entry[] = readFileSync(this.file(sessionId), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const messages = all.map((e) => ({ role: e.r, content: e.t }));
    if (opts.limit === undefined) return messages;
    // slice(-0) would return everything.
    return opts.limit > 0 ? messages.slice(-opts.limit) : [];
  }
}

/**
 * The last `turns` turns, or none for a session that doesn't exist yet.
 * A turn starts at a user message and runs until the next one.
 */
export async function recentTurns(store: MessageStore, sessionId: string, turns: number): Promise<Message[]> {
  let all: Message[];
  try {
    // No `limit`: it counts messages, and a turn can hold any number of them.
    all = await store.load(sessionId);
  } catch (error) {
    if (error instanceof SessionNotFound) return [];
    throw error;
  }
  const starts = all.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const from = starts.length > turns ? starts[starts.length - turns] : 0;
  return all.slice(from);
}
