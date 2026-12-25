import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

/** On-disk line format. Existing session files use these short keys. */
type Entry = { r: Message["role"]; t: string };

export class HistoryStore implements MessageStore {
  constructor(private dir = "data/history") {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  async append(id: string, messages: Message[]): Promise<void> {
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n");
    appendFileSync(this.file(id), lines.join(""));
  }

  async load(id: string, { limit }: { limit?: number } = {}): Promise<Message[]> {
    if (!existsSync(this.file(id))) throw new SessionNotFound(id);
    const all: Entry[] = readFileSync(this.file(id), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const from = limit === undefined ? 0 : Math.max(all.length - limit, 0);
    return all.slice(from).map((e) => ({ role: e.r, content: e.t }));
  }
}
