import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";
import { HistoryStore } from "./history";

/**
 * The last `turns` turns. A turn starts at a user message and runs until the next one, so it can
 * hold any number of messages; `load`'s `limit` counts messages and can't express this.
 */
function lastTurns(messages: Message[], turns: number): Message[] {
  const starts = messages.flatMap((m, i) => (m.role === "user" ? [i] : []));
  return starts.length > turns ? messages.slice(starts[starts.length - turns]) : messages;
}

/** A session has no file until its first append, so an unknown session is a new conversation. */
async function loadOrEmpty(store: MessageStore, sessionId: string): Promise<Message[]> {
  try {
    return await store.load(sessionId);
  } catch (err) {
    if (err instanceof SessionNotFound) return [];
    throw err;
  }
}

export async function buildPrompt(store: MessageStore, sessionId: string, question: string): Promise<string> {
  const context = lastTurns(await loadOrEmpty(store, sessionId), 3).map((m) => `${m.role}: ${m.content}`);
  return [...context, `user: ${question}`].join("\n");
}

if (import.meta.main) {
  console.log(await buildPrompt(new HistoryStore(), process.argv[2] ?? "demo", process.argv[3] ?? "what next?"));
}
