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

  // The write is synchronous so that appends land in call order, even when a caller doesn't await each one.
  async append(sessionId: string, messages: Message[]): Promise<void> {
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n");
    appendFileSync(this.file(sessionId), lines.join(""));
  }

  async load(sessionId: string, opts: { limit?: number } = {}): Promise<Message[]> {
    if (!existsSync(this.file(sessionId))) throw new SessionNotFound(`No such session: ${sessionId}`);
    const all: Entry[] = readFileSync(this.file(sessionId), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const from = opts.limit === undefined ? 0 : Math.max(0, all.length - opts.limit);
    return all.slice(from).map((e) => ({ role: e.r, content: e.t }));
  }
}

/**
 * The last `turns` turns, or none for a session that doesn't exist yet. A turn starts at a user message and runs
 * until the next one, so it has no fixed length and can't be expressed as a `load` limit, which counts messages.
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
  return all.slice(starts.length > turns ? starts[starts.length - turns] : 0);
}
