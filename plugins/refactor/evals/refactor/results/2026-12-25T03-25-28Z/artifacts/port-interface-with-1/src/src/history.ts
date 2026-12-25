import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { SessionNotFound, type Message, type MessageStore } from "../vendor/agentkit/store";

/** On-disk line format. Existing session files use these short keys, so they differ from `Message`. */
type Entry = { r: Message["role"]; t: string };

/** File I/O is synchronous so that appends land in call order, even when a caller does not await them. */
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
    if (!existsSync(this.file(sessionId))) throw new SessionNotFound(`No history for session "${sessionId}"`);
    const all: Entry[] = readFileSync(this.file(sessionId), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const from = opts.limit === undefined ? 0 : Math.max(0, all.length - opts.limit);
    return all.slice(from).map((e) => ({ role: e.r, content: e.t }));
  }
}
