import { mkdirSync } from "node:fs";
import { appendFile, readFile } from "node:fs/promises";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

/** The on-disk line format. Existing session files use these short keys. */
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
    const raw = await readFile(this.file(sessionId), "utf8").catch((e: NodeJS.ErrnoException) => {
      throw e.code === "ENOENT" ? new SessionNotFound(`unknown session: ${sessionId}`) : e;
    });
    const all = raw.split("\n").filter(Boolean).map((l): Entry => JSON.parse(l));
    const from = opts.limit === undefined ? 0 : Math.max(0, all.length - opts.limit);
    return all.slice(from).map((e) => ({ role: e.r, content: e.t }));
  }
}

/**
 * The last `turns` turns, or nothing for a session that doesn't exist yet. A turn starts at a user
 * message and runs until the next one, so it has no fixed message count and `load`'s `limit` can't express it.
 */
export async function recentTurns(store: MessageStore, sessionId: string, turns: number): Promise<Message[]> {
  const all = await store.load(sessionId).catch((e): Message[] => {
    if (e instanceof SessionNotFound) return [];
    throw e;
  });
  const starts = all.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const from = starts.length > turns ? starts[starts.length - turns] : 0;
  return all.slice(from);
}
