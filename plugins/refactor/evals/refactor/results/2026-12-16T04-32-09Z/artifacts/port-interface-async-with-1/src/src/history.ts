import { mkdirSync } from "node:fs";
import { appendFile, readFile } from "node:fs/promises";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

// On-disk format is unchanged: one {"r": role, "t": text} JSON object per line.
type Entry = { r: Message["role"]; t: string };

export class HistoryStore implements MessageStore {
  constructor(private dir = "data/history") {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  async append(sessionId: string, messages: Message[]): Promise<void> {
    if (messages.length === 0) return; // don't create an empty session file
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n");
    await appendFile(this.file(sessionId), lines.join(""));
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
    return limit <= 0 ? [] : all.slice(-limit);
  }
}
