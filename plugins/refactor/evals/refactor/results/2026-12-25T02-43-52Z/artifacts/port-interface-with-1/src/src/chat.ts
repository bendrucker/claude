import type { MessageStore } from "../vendor/agentkit/store";
import { buildPrompt } from "./prompt";

/** The tail of each session's queue, so one ask sees the previous one's turn. */
const queues = new Map<string, Promise<unknown>>();

export function ask(store: MessageStore, sessionId: string, question: string, reply: (prompt: string) => string): Promise<string> {
  const result = (queues.get(sessionId) ?? Promise.resolve()).then(async () => {
    const answer = reply(await buildPrompt(store, sessionId, question));
    await store.append(sessionId, [
      { role: "user", content: question },
      { role: "assistant", content: answer },
    ]);
    return answer;
  });
  // A failed ask must not block the ones queued behind it.
  queues.set(sessionId, result.catch(() => {}));
  return result;
}
