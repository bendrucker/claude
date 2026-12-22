import { expect, test } from "bun:test";
import { handle, loadConfig, resetLimits, routes } from "./server";

test("routes register at import", () => expect(routes.size).toBe(4));
test("signup then rate limit", async () => {
  resetLimits();
  const config = { ...loadConfig({}), rateLimit: 1 };
  const req = () => new Request("http://x/signup", { method: "POST", body: JSON.stringify({ email: "A.B+x@Gmail.com" }) });
  expect(await (await handle(req(), config, "c", 0)).json()).toEqual({ key: "ab@gmail.com" });
  expect((await handle(req(), config, "c", 1)).status).toBe(429);
});
