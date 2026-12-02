import { describe, expect, it } from "bun:test";
import { shadowedPlugins } from "./managed";

describe("shadowedPlugins", () => {
  it("flags a plugin a lower tier enables alongside managed settings, whatever its value", () => {
    const errors = shadowedPlugins(
      "managed.json",
      { "a@m": true },
      { "user.json": { "a@m": false, "b@m": true }, "project.json": { "a@m": true } },
    );
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain("user.json");
    expect(errors[0]).toContain("/enabledPlugins/a@m: already enabled in managed.json");
    expect(errors[1]).toContain("project.json");
  });

  it("passes plugins only one tier enables", () => {
    expect(
      shadowedPlugins("managed.json", { "a@m": true }, { "user.json": { "b@m": true } }),
    ).toEqual([]);
  });
});
