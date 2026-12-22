import type { MessageStore } from "../vendor/agentkit/store";
import { buildPrompt } from "./prompt";

// The last exchange queued for each session.
const queue = new Map<string, Promise<unknown>>();

/** Exchanges in one session run one at a time, so each prompt includes the ones before it. */
export function ask(store: MessageStore, sessionId: string, question: string, reply: (prompt: string) => string): Promise<string> {
  const result = (queue.get(sessionId) ?? Promise.resolve()).then(async () => {
    const answer = reply(await buildPrompt(store, sessionId, question));
    await store.append(sessionId, [
      { role: "user", content: question },
      { role: "assistant", content: answer },
    ]);
    return answer;
  });
  // A failed exchange must not block the next one.
  const settled: Promise<void> = result.then(() => {}, () => {}).then(() => {
    if (queue.get(sessionId) === settled) queue.delete(sessionId);
  });
  queue.set(sessionId, settled);
  return result;
}
