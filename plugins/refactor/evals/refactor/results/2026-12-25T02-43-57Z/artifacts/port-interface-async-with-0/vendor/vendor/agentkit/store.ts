export interface Message {
  role: "user" | "assistant" | "tool";
  content: string;
}

export class SessionNotFound extends Error {}

export interface MessageStore {
  append(sessionId: string, messages: Message[]): Promise<void>;
  /** The most recent `limit` messages, oldest first. Throws SessionNotFound for an unknown session. */
  load(sessionId: string, opts?: { limit?: number }): Promise<Message[]>;
}
