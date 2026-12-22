import { existsSync, mkdirSync } from "node:fs";
import { appendFile, readFile } from "node:fs/promises";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

export type Role = Message["role"];

/** On-disk line format, unchanged from the old HistoryStore so existing session files keep loading. */
type Entry = { r: Role; t: string };

/** agentkit MessageStore backed by one JSONL file per session under `dir`. */
export class FileMessageStore implements MessageStore {
  constructor(private dir = "data/history") {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  async append(sessionId: string, messages: Message[]): Promise<void> {
    if (messages.length === 0) return;
    // One write per call, so a batch lands together.
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n").join("");
    await appendFile(this.file(sessionId), lines);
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
    return all.slice(Math.max(0, all.length - Math.max(0, limit)));
  }
}

/**
 * The last `turns` turns of a session; a turn starts at a user message and runs until the next one.
 * When the session has no more than `turns` turns, everything is returned, including any messages
 * before the first user message. An unknown session yields []. (Matches the old HistoryStore.recent.)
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
