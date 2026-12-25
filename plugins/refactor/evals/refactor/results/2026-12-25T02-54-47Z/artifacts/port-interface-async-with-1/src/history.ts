import { existsSync, mkdirSync } from "node:fs";
import { appendFile, readFile } from "node:fs/promises";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

/** On-disk line format. Existing session files use these keys, so they differ from `Message`. */
type Entry = { r: Message["role"]; t: string };

export class HistoryStore implements MessageStore {
  constructor(private dir = "data/history") {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  async append(sessionId: string, messages: Message[]): Promise<void> {
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n");
    await appendFile(this.file(sessionId), lines.join(""));
  }

  async load(sessionId: string, opts: { limit?: number } = {}): Promise<Message[]> {
    if (!existsSync(this.file(sessionId))) throw new SessionNotFound(sessionId);
    const lines = (await readFile(this.file(sessionId), "utf8")).split("\n").filter(Boolean);
    const all = lines.map((l): Message => {
      const e: Entry = JSON.parse(l);
      return { role: e.r, content: e.t };
    });
    return opts.limit === undefined ? all : all.slice(Math.max(0, all.length - opts.limit));
  }
}

/**
 * The last `turns` turns, or none for a session that does not exist yet. A turn starts at a user
 * message and runs until the next one, so it can't be expressed as `load`'s message `limit`.
 */
export async function recentTurns(store: MessageStore, sessionId: string, turns: number): Promise<Message[]> {
  const all = await store.load(sessionId).catch((err): Message[] => {
    if (err instanceof SessionNotFound) return [];
    throw err;
  });
  const starts = all.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const from = starts.length > turns ? starts[starts.length - turns] : 0;
  return all.slice(from);
}
