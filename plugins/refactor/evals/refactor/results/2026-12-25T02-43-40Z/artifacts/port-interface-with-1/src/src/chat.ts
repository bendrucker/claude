import type { MessageStore } from "../vendor/agentkit/store";
import { buildPrompt } from "./prompt";

/** The latest call per session, so that overlapping calls run one at a time. */
const pending = new Map<string, Promise<unknown>>();

export function ask(store: MessageStore, sessionId: string, question: string, reply: (prompt: string) => string): Promise<string> {
  const run = async () => {
    const answer = reply(await buildPrompt(store, sessionId, question));
    await store.append(sessionId, [
      { role: "user", content: question },
      { role: "assistant", content: answer },
    ]);
    return answer;
  };
  // A failed call must not block the ones queued behind it.
  const result = (pending.get(sessionId) ?? Promise.resolve()).then(run, run);
  pending.set(sessionId, result);
  return result;
}
