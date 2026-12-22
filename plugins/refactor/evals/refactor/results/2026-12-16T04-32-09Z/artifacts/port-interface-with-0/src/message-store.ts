import { appendFile, mkdir, readFile } from "node:fs/promises";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

// On-disk format is unchanged from HistoryStore: one {"r": role, "t": text} per line.
type Entry = { r: Message["role"]; t: string };

export class FileMessageStore implements MessageStore {
  private ready: Promise<unknown>;

  constructor(private dir = "data/history") {
    this.ready = mkdir(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  async append(sessionId: string, messages: Message[]): Promise<void> {
    if (messages.length === 0) return; // don't create a session file for nothing
    await this.ready;
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n");
    await appendFile(this.file(sessionId), lines.join(""));
  }

  async load(sessionId: string, opts: { limit?: number } = {}): Promise<Message[]> {
    await this.ready;
    let raw: string;
    try {
      raw = await readFile(this.file(sessionId), "utf8");
    } catch (e: any) {
      if (e?.code === "ENOENT") throw new SessionNotFound(sessionId);
      throw e;
    }
    const all = raw.split("\n").filter(Boolean).map((l) => JSON.parse(l) as Entry);
    const msgs = all.map((e): Message => ({ role: e.r, content: e.t }));
    const { limit } = opts;
    if (limit === undefined) return msgs;
    return limit <= 0 ? [] : msgs.slice(-limit);
  }
}

/**
 * The last `turns` turns; a turn starts at a user message and runs until the next one.
 * MessageStore.load limits by message count, so turn windowing lives here, on the caller side.
 * An unknown session yields [] (as HistoryStore.recent did) rather than throwing.
 */
export async function recentTurns(
  store: MessageStore,
  sessionId: string,
  turns: number,
): Promise<{ role: Message["role"]; text: string }[]> {
  let all: Message[];
  try {
    all = await store.load(sessionId);
  } catch (e) {
    if (e instanceof SessionNotFound) return [];
    throw e;
  }
  const starts = all.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const from = starts.length > turns ? starts[starts.length - turns] : 0;
  return all.slice(from).map((m) => ({ role: m.role, text: m.content }));
}
