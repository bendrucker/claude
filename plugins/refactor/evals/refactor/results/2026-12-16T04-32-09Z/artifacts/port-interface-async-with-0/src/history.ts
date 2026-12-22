import { existsSync, mkdirSync } from "node:fs";
import { appendFile, readFile } from "node:fs/promises";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

export type Role = Message["role"];
type Entry = { r: Role; t: string };

/** File-backed MessageStore. On-disk format is unchanged: one `{"r","t"}` JSON object per line. */
export class HistoryStore implements MessageStore {
  constructor(private dir = "data/history") {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  async append(sessionId: string, messages: Message[]): Promise<void> {
    if (!messages.length) return;
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n");
    await appendFile(this.file(sessionId), lines.join(""));
  }

  async load(sessionId: string, opts: { limit?: number } = {}): Promise<Message[]> {
    const path = this.file(sessionId);
    if (!existsSync(path)) throw new SessionNotFound(sessionId);
    const all: Message[] = (await readFile(path, "utf8"))
      .split("\n")
      .filter(Boolean)
      .map((l) => {
        const e: Entry = JSON.parse(l);
        return { role: e.r, content: e.t };
      });
    const { limit } = opts;
    if (limit === undefined) return all;
    return limit <= 0 ? [] : all.slice(-limit);
  }
}

/**
 * The last `turns` turns of a session. A turn starts at a user message and runs until the next one.
 * Unknown sessions yield []. If the session has no more than `turns` turns, everything is returned,
 * including any messages before the first user message.
 *
 * MessageStore.load counts messages, not turns, so this loads the whole session and cuts it here.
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
