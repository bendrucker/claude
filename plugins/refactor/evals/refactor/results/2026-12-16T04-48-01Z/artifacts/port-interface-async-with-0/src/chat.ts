import type { MessageStore } from "../vendor/agentkit/store";
import { buildPrompt } from "./prompt";

export async function ask(
  store: MessageStore,
  sessionId: string,
  question: string,
  reply: (prompt: string) => string,
): Promise<string> {
  const answer = reply(await buildPrompt(store, sessionId, question));
  await store.append(sessionId, [
    { role: "user", content: question },
    { role: "assistant", content: answer },
  ]);
  return answer;
}
