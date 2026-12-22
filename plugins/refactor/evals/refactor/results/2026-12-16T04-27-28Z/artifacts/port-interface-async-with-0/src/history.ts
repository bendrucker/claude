import { mkdirSync } from "node:fs";
import { appendFile, readFile } from "node:fs/promises";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

export type Role = Message["role"];

/** On-disk line format. Kept as `{r, t}` so existing data/history/*.jsonl files stay readable. */
type Entry = { r: Role; t: string };

/** File-backed MessageStore: one JSONL file per session under `dir`. */
export class HistoryStore implements MessageStore {
  constructor(private dir = "data/history") {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  async append(sessionId: string, messages: Message[]): Promise<void> {
    if (messages.length === 0) return;
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n").join("");
    await appendFile(this.file(sessionId), lines);
  }

  async load(sessionId: string, opts?: { limit?: number }): Promise<Message[]> {
    let raw: string;
    try {
      raw = await readFile(this.file(sessionId), "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") throw new SessionNotFound(sessionId);
      throw e;
    }
    const all = raw
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l) as Entry)
      .map((e): Message => ({ role: e.r, content: e.t }));
    const limit = opts?.limit;
    if (limit === undefined) return all;
    return limit > 0 ? all.slice(-limit) : [];
  }
}

/**
 * The last `turns` turns of a session, oldest first; [] for an unknown session.
 * A turn starts at a user message and runs until the next one. If the session has
 * no more than `turns` user messages, everything is returned, including any messages
 * before the first user message. MessageStore's `limit` counts messages, not turns,
 * so this loads the whole session and cuts it here.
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
