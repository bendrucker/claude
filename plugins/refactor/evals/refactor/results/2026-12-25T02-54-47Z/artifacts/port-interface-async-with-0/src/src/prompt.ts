import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";
import { HistoryStore } from "./history";

/**
 * The last `turns` turns, or nothing for a new session. A turn starts at a user message and runs until the next one,
 * so its length varies and `load`'s message `limit` can't select it.
 */
async function recentTurns(store: MessageStore, sessionId: string, turns: number): Promise<Message[]> {
  const all = await store.load(sessionId).catch((e) => {
    if (e instanceof SessionNotFound) return [];
    throw e;
  });
  const starts = all.flatMap((m, i) => (m.role === "user" ? [i] : []));
  return starts.length > turns ? all.slice(starts[starts.length - turns]) : all;
}

export async function buildPrompt(store: MessageStore, sessionId: string, question: string): Promise<string> {
  const context = (await recentTurns(store, sessionId, 3)).map((m) => `${m.role}: ${m.content}`);
  return [...context, `user: ${question}`].join("\n");
}

if (import.meta.main) {
  console.log(await buildPrompt(new HistoryStore(), process.argv[2] ?? "demo", process.argv[3] ?? "what next?"));
}
