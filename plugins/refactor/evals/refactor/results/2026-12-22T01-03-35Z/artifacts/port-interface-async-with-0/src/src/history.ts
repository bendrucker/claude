import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";

export type Role = Message["role"];
type Entry = { r: Role; t: string };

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
    const all = readFileSync(this.file(sessionId), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line): Message => {
        const { r, t }: Entry = JSON.parse(line);
        return { role: r, content: t };
      });
    return limit === undefined ? all : all.slice(Math.max(all.length - limit, 0));
  }

  // `add` and `recent` are the pre-MessageStore implementation. Nothing in src/ calls them;
  // test/parity.test.ts compares against them. Delete both, and that test, at cutover.

  add(id: string, role: Role, text: string) {
    appendFileSync(this.file(id), JSON.stringify({ r: role, t: text } satisfies Entry) + "\n");
  }

  /** The last `turns` turns. A turn starts at a user message and runs until the next one. */
  recent(id: string, turns: number): { role: Role; text: string }[] {
    if (!existsSync(this.file(id))) return [];
    const all: Entry[] = readFileSync(this.file(id), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const starts = all.flatMap((e, i) => (e.r === "user" ? [i] : []));
    const from = starts.length > turns ? starts[starts.length - turns] : 0;
    return all.slice(from).map((e) => ({ role: e.r, text: e.t }));
  }
}
