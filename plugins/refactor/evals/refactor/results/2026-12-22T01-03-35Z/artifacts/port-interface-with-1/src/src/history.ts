import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { SessionNotFound, type Message, type MessageStore } from "../vendor/agentkit/store";

// The on-disk line format. Existing session files use it, so it differs from Message.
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
    if (!existsSync(this.file(sessionId))) throw new SessionNotFound(sessionId);
    const all = readFileSync(this.file(sessionId), "utf8").split("\n").filter(Boolean).map((l): Message => {
      const e: Entry = JSON.parse(l);
      return { role: e.r, content: e.t };
    });
    if (opts.limit === undefined) return all;
    return opts.limit > 0 ? all.slice(-opts.limit) : [];
  }
}
