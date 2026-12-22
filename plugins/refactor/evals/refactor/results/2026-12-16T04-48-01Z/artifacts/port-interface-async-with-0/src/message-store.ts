import { appendFile, mkdir, readFile } from "node:fs/promises";
import { mkdirSync } from "node:fs";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

/** On-disk line format, shared with files written by the old HistoryStore. */
type Entry = { r: Message["role"]; t: string };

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
    await mkdir(this.dir, { recursive: true });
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
    const all: Message[] = raw
      .split("\n")
      .filter(Boolean)
      .map((l) => {
        const e: Entry = JSON.parse(l);
        return { role: e.r, content: e.t };
      });
    const limit = opts?.limit;
    if (limit === undefined) return all;
    return limit > 0 ? all.slice(-limit) : [];
  }
}

/**
 * The last `turns` turns of a session; [] for an unknown session.
 * A turn starts at a user message and runs until the next one. If the session
 * has no more than `turns` user messages, everything (including any leading
 * non-user messages) is returned. MessageStore's `limit` counts messages, not
 * turns, so this loads the full session and cuts it here.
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
