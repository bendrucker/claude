import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";
import { HistoryStore } from "./history";

const CONTEXT_TURNS = 3;

/** The last `turns` turns. A turn starts at a user message and runs until the next one. */
function lastTurns(messages: Message[], turns: number): Message[] {
  const starts = messages.flatMap((m, i) => (m.role === "user" ? [i] : []));
  return starts.length > turns ? messages.slice(starts[starts.length - turns]) : messages;
}

/** The session's whole history, or nothing for a session that has not started yet. */
async function loadHistory(store: MessageStore, sessionId: string): Promise<Message[]> {
  try {
    return await store.load(sessionId);
  } catch (e) {
    if (e instanceof SessionNotFound) return [];
    throw e;
  }
}

export async function buildPrompt(store: MessageStore, sessionId: string, question: string): Promise<string> {
  // `load`'s limit counts messages, and a turn can hold any number of them, so window by turn here.
  const recent = lastTurns(await loadHistory(store, sessionId), CONTEXT_TURNS);
  const context = recent.map((m) => `${m.role}: ${m.content}`);
  return [...context, `user: ${question}`].join("\n");
}

if (import.meta.main) {
  console.log(await buildPrompt(new HistoryStore(), process.argv[2] ?? "demo", process.argv[3] ?? "what next?"));
}
