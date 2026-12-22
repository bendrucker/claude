// Temporary: delete at cutover, together with HistoryStore's `add` and `recent`.
import { expect, test } from "bun:test";
import { HistoryStore } from "../src/history";
import { recentTurns } from "../src/prompt";

test("recentTurns matches the old recent() on the checked-in sessions", async () => {
  const store = new HistoryStore();
  for (const id of ["demo", "ragged", "short", "fresh"]) {
    for (let turns = 0; turns <= 7; turns++) {
      const now = (await recentTurns(store, id, turns)).map((m) => ({ role: m.role, text: m.content }));
      expect(now).toEqual(store.recent(id, turns));
    }
  }
});
