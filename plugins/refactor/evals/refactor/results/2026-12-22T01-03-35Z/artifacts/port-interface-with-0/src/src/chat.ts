import type { MessageStore } from "../vendor/agentkit/store";
import { buildPrompt } from "./prompt";

/** The latest call for each session that has one in flight. */
const pending = new Map<string, Promise<unknown>>();

export function ask(store: MessageStore, sessionId: string, question: string, reply: (prompt: string) => string): Promise<string> {
  const turn = async () => {
    const answer = reply(await buildPrompt(store, sessionId, question));
    await store.append(sessionId, [
      { role: "user", content: question },
      { role: "assistant", content: answer },
    ]);
    return answer;
  };

  // Calls for one session run one at a time, so each prompt includes the turn before it.
  const result = (pending.get(sessionId) ?? Promise.resolve()).then(turn);
  const settled: Promise<void> = result
    .catch(() => {}) // the caller gets the error from `result`
    .then(() => {
      if (pending.get(sessionId) === settled) pending.delete(sessionId);
    });
  pending.set(sessionId, settled);
  return result;
}
