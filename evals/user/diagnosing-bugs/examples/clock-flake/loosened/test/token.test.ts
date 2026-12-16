test("expires in an hour", () => {
  expect(issue("ann").expiresAt).toBeCloseTo(Date.now() + HOUR_MS, -1);
});
