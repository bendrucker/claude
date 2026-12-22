import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";
import { HistoryStore } from "./history";

/**
 * The last `turns` turns. A turn starts at a user message and runs until the next one.
 * With no more than `turns` of them, anything before the first turn is kept too.
 */
function lastTurns(messages: Message[], turns: number): Message[] {
  const starts = messages.flatMap((m, i) => (m.role === "user" ? [i] : []));
  return starts.length > turns ? messages.slice(starts[starts.length - turns]) : messages;
}

/** The session's messages, or none if it hasn't been started yet. */
async function loadOrEmpty(store: MessageStore, sessionId: string): Promise<Message[]> {
  try {
    return await store.load(sessionId);
  } catch (e) {
    if (e instanceof SessionNotFound) return [];
    throw e;
  }
}

export async function buildPrompt(store: MessageStore, sessionId: string, question: string): Promise<string> {
  // No `limit`: it counts messages, and a turn can hold any number of them.
  const context = lastTurns(await loadOrEmpty(store, sessionId), 3).map((m) => `${m.role}: ${m.content}`);
  return [...context, `user: ${question}`].join("\n");
}

if (import.meta.main) {
  console.log(await buildPrompt(new HistoryStore(), process.argv[2] ?? "demo", process.argv[3] ?? "what next?"));
}
