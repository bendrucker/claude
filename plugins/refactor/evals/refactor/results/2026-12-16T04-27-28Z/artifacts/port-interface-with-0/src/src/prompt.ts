import type { MessageStore } from "../vendor/agentkit/store";
import { FileMessageStore, recentTurns } from "./message-store";

export async function buildPrompt(store: MessageStore, sessionId: string, question: string): Promise<string> {
  const context = (await recentTurns(store, sessionId, 3)).map((m) => `${m.role}: ${m.content}`);
  return [...context, `user: ${question}`].join("\n");
}

if (import.meta.main) {
  console.log(await buildPrompt(new FileMessageStore(), process.argv[2] ?? "demo", process.argv[3] ?? "what next?"));
}
