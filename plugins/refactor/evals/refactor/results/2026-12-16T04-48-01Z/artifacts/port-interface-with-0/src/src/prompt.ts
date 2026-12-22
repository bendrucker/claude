import { SessionNotFound, type Message, type MessageStore } from "../vendor/agentkit/store";
import { HistoryStore } from "./history";

/**
 * The last `turns` turns of a session. A turn starts at a user message and runs until the next one.
 * MessageStore's `limit` counts messages, not turns, so this loads the whole session and windows it here.
 * An unknown session yields no history, as before.
 */
export async function recentTurns(store: MessageStore, sessionId: string, turns: number): Promise<Message[]> {
  let all: Message[];
  try {
    all = await store.load(sessionId);
  } catch (e) {
    if (e instanceof SessionNotFound) return [];
    throw e;
  }
  const starts = all.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const from = starts.length > turns ? starts[starts.length - turns] : 0;
  return all.slice(from);
}

export async function buildPrompt(store: MessageStore, sessionId: string, question: string): Promise<string> {
  const context = (await recentTurns(store, sessionId, 3)).map((m) => `${m.role}: ${m.content}`);
  return [...context, `user: ${question}`].join("\n");
}

if (import.meta.main) {
  console.log(await buildPrompt(new HistoryStore(), process.argv[2] ?? "demo", process.argv[3] ?? "what next?"));
}
