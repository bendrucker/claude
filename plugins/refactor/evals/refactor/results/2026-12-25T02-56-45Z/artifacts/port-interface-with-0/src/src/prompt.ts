import { SessionNotFound, type Message, type MessageStore } from "../vendor/agentkit/store";
import { HistoryStore } from "./history";

/** The last `turns` turns. A turn starts at a user message and runs until the next one. */
function lastTurns(messages: Message[], turns: number): Message[] {
  const starts = messages.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const from = starts.length > turns ? starts[starts.length - turns] : 0;
  return messages.slice(from);
}

/** A session with no history yet is empty, not an error. */
async function loadSession(store: MessageStore, sessionId: string): Promise<Message[]> {
  try {
    return await store.load(sessionId);
  } catch (error) {
    if (error instanceof SessionNotFound) return [];
    throw error;
  }
}

export async function buildPrompt(store: MessageStore, sessionId: string, question: string): Promise<string> {
  // load()'s limit counts messages, not turns, so load everything and cut by turns here.
  const context = lastTurns(await loadSession(store, sessionId), 3).map((m) => `${m.role}: ${m.content}`);
  return [...context, `user: ${question}`].join("\n");
}

if (import.meta.main) {
  console.log(await buildPrompt(new HistoryStore(), process.argv[2] ?? "demo", process.argv[3] ?? "what next?"));
}
