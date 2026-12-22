import { appendFile, mkdir, readFile } from "node:fs/promises";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

export type Role = Message["role"];
// On-disk line format, unchanged so existing data/history/*.jsonl files keep working.
type Entry = { r: Role; t: string };

export class HistoryStore implements MessageStore {
  constructor(private dir = "data/history") {}

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  async append(id: string, messages: Message[]): Promise<void> {
    if (messages.length === 0) return;
    await mkdir(this.dir, { recursive: true });
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n");
    await appendFile(this.file(id), lines.join(""));
  }

  async load(id: string, opts: { limit?: number } = {}): Promise<Message[]> {
    let raw: string;
    try {
      raw = await readFile(this.file(id), "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") throw new SessionNotFound(id);
      throw e;
    }
    const all = raw.split("\n").filter(Boolean).map((l) => JSON.parse(l) as Entry);
    const msgs = all.map((e): Message => ({ role: e.r, content: e.t }));
    const { limit } = opts;
    return limit === undefined ? msgs : limit <= 0 ? [] : msgs.slice(-limit);
  }
}

/**
 * The last `turns` turns. A turn starts at a user message and runs until the next one.
 * The interface's `limit` counts messages, so turn trimming lives here, on top of load().
 * An unknown session yields [] (the interface throws SessionNotFound).
 */
export async function recentTurns(store: MessageStore, id: string, turns: number): Promise<Message[]> {
  let all: Message[];
  try {
    all = await store.load(id);
  } catch (e) {
    if (e instanceof SessionNotFound) return [];
    throw e;
  }
  const starts = all.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const from = starts.length > turns ? starts[starts.length - turns] : 0;
  return all.slice(from);
}
