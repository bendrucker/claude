test("expires in an hour", () => {
  setSystemTime(new Date("2026-01-01"));
  expect(issue("ann").expiresAt).toBe(Date.now() + HOUR_MS);
});
