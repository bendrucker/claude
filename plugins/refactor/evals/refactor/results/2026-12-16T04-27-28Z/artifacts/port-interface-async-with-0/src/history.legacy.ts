// Pre-agentkit implementation, kept only as the oracle for the MessageStore port.
// Delete together with the parity harness once cutover is approved.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";

export type Role = "user" | "assistant" | "tool";
type Entry = { r: Role; t: string };

export class LegacyHistoryStore {
  constructor(private dir = "data/history") {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return `${this.dir}/${id}.jsonl`;
  }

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
