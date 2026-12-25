import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { SessionNotFound, type Message, type MessageStore } from "../vendor/agentkit/store";

/** On-disk line format. Existing session files use it, so it differs from `Message` on purpose. */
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
    appendFileSync(this.file(sessionId), lines.join(""));
  }

  async load(sessionId: string, opts: { limit?: number } = {}): Promise<Message[]> {
    let raw: string;
    try {
      raw = readFileSync(this.file(sessionId), "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new SessionNotFound(sessionId);
      throw error;
    }
    const all = raw.split("\n").filter(Boolean).map((line): Message => {
      const entry: Entry = JSON.parse(line);
      return { role: entry.r, content: entry.t };
    });
    // Not slice(-limit): a limit of 0 would return everything.
    return opts.limit === undefined ? all : all.slice(Math.max(0, all.length - opts.limit));
  }
}
