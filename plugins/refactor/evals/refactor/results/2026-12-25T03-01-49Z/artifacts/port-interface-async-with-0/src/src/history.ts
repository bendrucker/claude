import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

/** On-disk line format. Existing session files use it, so it differs from `Message`. */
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
    const all: Entry[] = readFileSync(this.file(sessionId), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    // Not slice(-limit): a limit of 0 would return everything.
    const recent = limit === undefined ? all : all.slice(Math.max(0, all.length - limit));
    return recent.map((e) => ({ role: e.r, content: e.t }));
  }
}
