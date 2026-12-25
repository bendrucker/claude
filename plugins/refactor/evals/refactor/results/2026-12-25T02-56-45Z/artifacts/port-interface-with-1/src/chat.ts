import type { MessageStore } from "../vendor/agentkit/store";
import { buildPrompt } from "./prompt";

// The latest ask per session. Each one waits for the one before, so its prompt includes that turn.
const pending = new Map<string, Promise<unknown>>();

export function ask(store: MessageStore, sessionId: string, question: string, reply: (prompt: string) => string): Promise<string> {
  const run = (pending.get(sessionId) ?? Promise.resolve()).then(async () => {
    const answer = reply(await buildPrompt(store, sessionId, question));
    await store.append(sessionId, [
      { role: "user", content: question },
      { role: "assistant", content: answer },
    ]);
    return answer;
  });
  // A failed ask must not block the ones queued behind it.
  pending.set(sessionId, run.catch(() => {}));
  return run;
}
