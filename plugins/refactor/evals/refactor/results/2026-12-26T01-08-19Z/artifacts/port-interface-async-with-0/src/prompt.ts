import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";
import { HistoryStore } from "./history";

/** The last `turns` turns. A turn starts at a user message and runs until the next one. */
function lastTurns(messages: Message[], turns: number): Message[] {
  const starts = messages.flatMap((m, i) => (m.role === "user" ? [i] : []));
  return starts.length > turns ? messages.slice(starts[starts.length - turns]) : messages;
}

export async function buildPrompt(store: MessageStore, sessionId: string, question: string): Promise<string> {
  // `limit` counts messages and a turn can hold any number of them, so load everything and cut by turn.
  const history = await store.load(sessionId).catch((err): Message[] => {
    if (err instanceof SessionNotFound) return []; // a new session has no history yet
    throw err;
  });
  const context = lastTurns(history, 3).map((m) => `${m.role}: ${m.content}`);
  return [...context, `user: ${question}`].join("\n");
}

if (import.meta.main) {
  console.log(await buildPrompt(new HistoryStore(), process.argv[2] ?? "demo", process.argv[3] ?? "what next?"));
}
