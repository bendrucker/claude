import type { MessageStore } from "../vendor/agentkit/store";
import { buildPrompt } from "./prompt";

/** The latest `ask` still running for each session. */
const pending = new Map<string, Promise<void>>();

export function ask(store: MessageStore, sessionId: string, question: string, reply: (prompt: string) => string): Promise<string> {
  // One at a time per session, so each prompt includes the exchange before it.
  const answered = (pending.get(sessionId) ?? Promise.resolve()).then(async () => {
    const answer = reply(await buildPrompt(store, sessionId, question));
    await store.append(sessionId, [
      { role: "user", content: question },
      { role: "assistant", content: answer },
    ]);
    return answer;
  });
  const release = () => {
    if (pending.get(sessionId) === settled) pending.delete(sessionId);
  };
  const settled: Promise<void> = answered.then(release, release);
  pending.set(sessionId, settled);
  return answered;
}
