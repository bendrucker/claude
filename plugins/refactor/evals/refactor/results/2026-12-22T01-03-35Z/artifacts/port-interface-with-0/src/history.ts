import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { SessionNotFound, type Message, type MessageStore } from "../vendor/agentkit/store";

/** The on-disk line format. It differs from `Message` so that existing session files keep working. */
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

  async load(sessionId: string, { limit }: { limit?: number } = {}): Promise<Message[]> {
    if (!existsSync(this.file(sessionId))) throw new SessionNotFound(sessionId);
    const entries: Entry[] = readFileSync(this.file(sessionId), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const all = entries.map((e) => ({ role: e.r, content: e.t }));
    return limit === undefined ? all : all.slice(Math.max(all.length - limit, 0));
  }
}
