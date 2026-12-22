import { existsSync, mkdirSync } from "node:fs";
import { appendFile, readFile } from "node:fs/promises";
import { SessionNotFound, type Message, type MessageStore } from "../vendor/agentkit/store";

export type Role = Message["role"];
/** On-disk line format. Existing session files under data/history use it, so it must not change. */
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
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n").join("");
    await appendFile(this.file(sessionId), lines);
  }

  /** The most recent `limit` messages (all if omitted), oldest first. Throws SessionNotFound for an unknown session. */
  async load(sessionId: string, opts?: { limit?: number }): Promise<Message[]> {
    const path = this.file(sessionId);
    if (!existsSync(path)) throw new SessionNotFound(sessionId);
    const all: Message[] = (await readFile(path, "utf8"))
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
