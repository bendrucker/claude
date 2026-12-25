import { mkdirSync } from "node:fs";
import { appendFile, readFile } from "node:fs/promises";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

/** One line of a session file. */
type Entry = { r: Message["role"]; t: string };

export class HistoryStore implements MessageStore {
  constructor(private dir = "data/history") {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  async append(sessionId: string, messages: Message[]): Promise<void> {
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n");
    await appendFile(this.file(sessionId), lines.join(""));
  }

  async load(sessionId: string, opts: { limit?: number } = {}): Promise<Message[]> {
    let data: string;
    try {
      data = await readFile(this.file(sessionId), "utf8");
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") throw new SessionNotFound(sessionId);
      throw err;
    }
    const all = data.split("\n").filter(Boolean).map((line): Message => {
      const { r, t }: Entry = JSON.parse(line);
      return { role: r, content: t };
    });
    // Not slice(-limit): that returns everything when limit is 0.
    return all.slice(Math.max(0, all.length - (opts.limit ?? all.length)));
  }
}
