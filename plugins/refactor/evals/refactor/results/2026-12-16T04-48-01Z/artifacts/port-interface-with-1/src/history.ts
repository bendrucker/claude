import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { SessionNotFound, type Message, type MessageStore } from "../vendor/agentkit/store";

export type Role = Message["role"];

/** On-disk line format. Kept as `{r, t}` so existing files under data/history/ stay readable. */
type Entry = { r: Role; t: string };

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

  /** The most recent `limit` messages, oldest first. Throws SessionNotFound for an unknown session. */
  async load(sessionId: string, opts: { limit?: number } = {}): Promise<Message[]> {
    if (!existsSync(this.file(sessionId))) throw new SessionNotFound(sessionId);
    const all: Message[] = readFileSync(this.file(sessionId), "utf8")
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

/** The last `turns` turns of `messages`. A turn starts at a user message and runs until the next one. */
export function lastTurns(messages: Message[], turns: number): Message[] {
  const starts = messages.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const from = starts.length > turns ? starts[starts.length - turns] : 0;
  return messages.slice(from);
}

/** Recent turns of a session, or [] if the session doesn't exist yet. */
export async function recentTurns(store: MessageStore, sessionId: string, turns: number): Promise<Message[]> {
  try {
    return lastTurns(await store.load(sessionId), turns);
  } catch (err) {
    if (err instanceof SessionNotFound) return [];
    throw err;
  }
}
