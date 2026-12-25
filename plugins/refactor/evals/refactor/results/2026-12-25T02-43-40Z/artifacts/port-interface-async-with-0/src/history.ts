import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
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

  async append(id: string, messages: Message[]): Promise<void> {
    // Writing nothing would still create the file, turning an unknown session into a known one.
    if (messages.length === 0) return;
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n");
    appendFileSync(this.file(id), lines.join(""));
  }

  async load(id: string, { limit }: { limit?: number } = {}): Promise<Message[]> {
    if (!existsSync(this.file(id))) throw new SessionNotFound(id);
    const entries: Entry[] = readFileSync(this.file(id), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const messages = entries.map((e) => ({ role: e.r, content: e.t }));
    if (limit === undefined) return messages;
    // slice(-0) would return everything.
    return limit > 0 ? messages.slice(-limit) : [];
  }
}
