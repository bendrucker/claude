import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";
import { HistoryStore } from "./history";

/** The last `turns` turns. A turn starts at a user message and runs until the next one. */
async function recentTurns(store: MessageStore, sessionId: string, turns: number): Promise<Message[]> {
  let all: Message[];
  try {
    // `limit` counts messages and a turn has no fixed length, so load everything and cut here.
    all = await store.load(sessionId);
  } catch (error) {
    if (error instanceof SessionNotFound) return [];
    throw error;
  }
  const starts = all.flatMap((m, i) => (m.role === "user" ? [i] : []));
  return all.slice(starts.length > turns ? starts[starts.length - turns] : 0);
}

export async function buildPrompt(store: MessageStore, sessionId: string, question: string): Promise<string> {
  const context = (await recentTurns(store, sessionId, 3)).map((m) => `${m.role}: ${m.content}`);
  return [...context, `user: ${question}`].join("\n");
}

if (import.meta.main) {
  console.log(await buildPrompt(new HistoryStore(), process.argv[2] ?? "demo", process.argv[3] ?? "what next?"));
}
