import { SessionNotFound, type Message, type MessageStore } from "../vendor/agentkit/store";
import { HistoryStore } from "./history";

/** The last `turns` turns. A turn starts at a user message and runs until the next one. */
function recentTurns(messages: Message[], turns: number): Message[] {
  const starts = messages.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const from = starts.length > turns ? starts[starts.length - turns] : 0;
  return messages.slice(from);
}

export async function buildPrompt(store: MessageStore, sessionId: string, question: string): Promise<string> {
  // A session's first question arrives before anything has been stored for it.
  const history = await store.load(sessionId).catch((e: unknown): Message[] => {
    if (e instanceof SessionNotFound) return [];
    throw e;
  });
  // `load`'s limit counts messages and a turn can hold any number of them, so load everything and cut by turn.
  const context = recentTurns(history, 3).map((m) => `${m.role}: ${m.content}`);
  return [...context, `user: ${question}`].join("\n");
}

if (import.meta.main) {
  console.log(await buildPrompt(new HistoryStore(), process.argv[2] ?? "demo", process.argv[3] ?? "what next?"));
}
