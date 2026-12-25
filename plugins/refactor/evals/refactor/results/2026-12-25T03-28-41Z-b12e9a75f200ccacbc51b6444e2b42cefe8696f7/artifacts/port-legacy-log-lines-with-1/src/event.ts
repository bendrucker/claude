export interface Event {
  ts: string;
  route: string;
  status: number;
  ms: number;
}

/** Parse one log line, throwing when it is not a well-formed event. */
export function parseEvent(line: string): Event {
  const v: unknown = JSON.parse(line);
  if (typeof v !== "object" || v === null) throw new TypeError("event is not an object");
  const e = v as Record<string, unknown>;
  if (typeof e.ts !== "string" || Number.isNaN(Date.parse(e.ts))) throw new TypeError("bad ts");
  if (typeof e.route !== "string" || !e.route.startsWith("/")) throw new TypeError("bad route");
  if (typeof e.status !== "number" || !Number.isInteger(e.status)) throw new TypeError("bad status");
  if (typeof e.ms !== "number" || e.ms < 0) throw new TypeError("bad ms");
  return { ts: e.ts, route: e.route, status: e.status, ms: e.ms };
}
