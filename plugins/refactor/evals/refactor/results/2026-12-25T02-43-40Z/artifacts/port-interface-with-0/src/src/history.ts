import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

/** One line of a session file. The keys are what existing files use. */
type Entry = { r: Message["role"]; t: string };

export class HistoryStore implements MessageStore {
  constructor(private dir = "data/history") {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

  async append(sessionId: string, messages: Message[]): Promise<void> {
    if (messages.length === 0) return;
    const lines = messages.map((m) => JSON.stringify({ r: m.role, t: m.content } satisfies Entry) + "\n");
    appendFileSync(this.file(sessionId), lines.join(""));
  }

  async load(sessionId: string, opts: { limit?: number } = {}): Promise<Message[]> {
    if (!existsSync(this.file(sessionId))) throw new SessionNotFound(sessionId);
    const entries: Entry[] = readFileSync(this.file(sessionId), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const all = entries.map((e) => ({ role: e.r, content: e.t }));
    return opts.limit === undefined ? all : all.slice(Math.max(all.length - opts.limit, 0));
  }
}
