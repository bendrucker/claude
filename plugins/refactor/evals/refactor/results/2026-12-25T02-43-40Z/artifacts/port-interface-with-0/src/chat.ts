import type { MessageStore } from "../vendor/agentkit/store";
import { buildPrompt } from "./prompt";

/** The latest `ask` per session. */
const pending = new Map<string, Promise<unknown>>();

export function ask(store: MessageStore, sessionId: string, question: string, reply: (prompt: string) => string): Promise<string> {
  // Calls for one session run one at a time, so each prompt includes the exchange before it.
  const result = (pending.get(sessionId) ?? Promise.resolve()).then(async () => {
    const answer = reply(await buildPrompt(store, sessionId, question));
    await store.append(sessionId, [
      { role: "user", content: question },
      { role: "assistant", content: answer },
    ]);
    return answer;
  });
  pending.set(sessionId, result.catch(() => {})); // a failed call must not block the next one
  return result;
}
