import type { MessageStore } from "../vendor/agentkit/store";
import { buildPrompt } from "./prompt";

const queues = new Map<string, Promise<unknown>>();

/** Calls for one session run one at a time, so each prompt includes the exchange before it. */
export function ask(store: MessageStore, sessionId: string, question: string, reply: (prompt: string) => string): Promise<string> {
  const result = (queues.get(sessionId) ?? Promise.resolve()).then(async () => {
    const answer = reply(await buildPrompt(store, sessionId, question));
    await store.append(sessionId, [
      { role: "user", content: question },
      { role: "assistant", content: answer },
    ]);
    return answer;
  });
  // A failed call must not block the ones queued behind it.
  queues.set(sessionId, result.catch(() => {}));
  return result;
}
