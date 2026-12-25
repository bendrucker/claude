import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

/** One line of a session file. Existing files use this shape, so it differs from `Message`. */
type Entry = { r: Message["role"]; t: string };

export class HistoryStore implements MessageStore {
  constructor(private dir = "data/history") {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  async append(id: string, messages: Message[]): Promise<void> {
    if (messages.length === 0) return;
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n");
    // Synchronous, so that concurrent appends in one process cannot interleave.
    appendFileSync(this.file(id), lines.join(""));
  }

  async load(id: string, { limit }: { limit?: number } = {}): Promise<Message[]> {
    if (!existsSync(this.file(id))) throw new SessionNotFound(id);
    const all: Entry[] = readFileSync(this.file(id), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    // Not slice(-limit): a limit of 0 would return everything.
    const recent = limit === undefined ? all : all.slice(Math.max(all.length - limit, 0));
    return recent.map((e) => ({ role: e.r, content: e.t }));
  }
}

/**
 * The last `turns` turns, or nothing for an unknown session.
 * A turn starts at a user message and runs until the next one.
 */
export async function recentTurns(store: MessageStore, id: string, turns: number): Promise<Message[]> {
  // A turn has no fixed message count, so `limit` cannot express this window.
  const all = await store.load(id).catch((error): Message[] => {
    if (error instanceof SessionNotFound) return [];
    throw error;
  });
  const starts = all.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const from = starts.length > turns ? starts[starts.length - turns] : 0;
  return all.slice(from);
}
