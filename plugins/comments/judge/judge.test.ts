import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { loadPrompt, parseVerdict, sha256 } from "./judge";
import type { JsonObject } from "../../../packages/decode/index";

function raw(over: JsonObject = {}): JsonObject {
  return {
    action: "trim",
    category: "restate-the-what",
    confidence: "high",
    rationale: "r",
    ...over,
  };
}

describe("parseVerdict", () => {
  test("accepts a keep verdict and defaults rewrite to null", () => {
    const v = parseVerdict(raw({ action: "keep", category: null }), "x");
    expect(v.action).toBe("keep");
    expect(v.rewrite).toBeNull();
  });

  test("accepts a rewrite verdict carrying non-empty rewrite text", () => {
    const v = parseVerdict(
      raw({ action: "rewrite", category: "voice", rewrite: "// the fact" }),
      "x",
    );
    expect(v.action).toBe("rewrite");
    expect(v.rewrite).toBe("// the fact");
  });

  test("drops rewrite text on a non-rewrite action by rejecting it", () => {
    expect(() => parseVerdict(raw({ action: "trim", rewrite: "// stray" }), "x")).toThrow(
      /only valid when action is "rewrite"/,
    );
  });

  test("requires non-empty rewrite text when the action is rewrite", () => {
    expect(() =>
      parseVerdict(raw({ action: "rewrite", category: "voice", rewrite: "" }), "x"),
    ).toThrow(/non-empty string/);
    expect(() => parseVerdict(raw({ action: "rewrite", category: "voice" }), "x")).toThrow(
      /non-empty string/,
    );
  });

  test("rejects an unknown action", () => {
    expect(() => parseVerdict(raw({ action: "delete" }), "x")).toThrow(/"action" must be one of/);
  });

  test.each<{ name: string; value: unknown; error: RegExp }>([
    {
      name: "rejects a category outside the taxonomy",
      value: raw({ category: "vibes" }),
      error: /"category" must be one of/,
    },
    {
      name: "rejects a confidence outside low/medium/high",
      value: raw({ confidence: "certain" }),
      error: /"confidence" must be one of/,
    },
    {
      name: "rejects a non-string rationale",
      value: raw({ rationale: 7 }),
      error: /"rationale" must be a string/,
    },
    { name: "rejects a non-object verdict", value: "nope", error: /must be an object/ },
  ])("$name", ({ value, error }) => {
    expect(() => parseVerdict(value, "x")).toThrow(error);
  });

  test.each<{ name: string; over: JsonObject; error?: RegExp; trimTo?: string }>([
    {
      name: "accepts trimTo on a trim verdict",
      over: { trimTo: "# the kept why" },
      trimTo: "# the kept why",
    },
    {
      name: "accepts a trim verdict without trimTo (whole-comment delete)",
      over: {},
    },
    {
      name: "rejects an empty trimTo",
      over: { trimTo: "" },
      error: /"trimTo" must be a non-empty string/,
    },
    {
      name: "rejects a non-string trimTo",
      over: { trimTo: [2] },
      error: /"trimTo" must be a non-empty string/,
    },
    {
      name: "rejects trimTo on keep",
      over: { action: "keep", category: null, trimTo: "# stray" },
      error: /"trimTo" is only valid when action is "trim"/,
    },
    {
      name: "rejects trimTo on rewrite",
      over: { action: "rewrite", category: "voice", rewrite: "// fact", trimTo: "# stray" },
      error: /"trimTo" is only valid when action is "trim"/,
    },
  ])("$name", ({ over, error, trimTo }) => {
    if (error) {
      expect(() => parseVerdict(raw(over), "x")).toThrow(error);
      return;
    }
    const v = parseVerdict(raw(over), "x");
    if (trimTo != null && trimTo !== "") {
      expect(v.trimTo).toBe(trimTo);
    } else {
      expect(v.trimTo).toBeUndefined();
    }
  });

  test("preserves suggestedFix and drops a legacy trimToLines", () => {
    const v = parseVerdict(raw({ suggestedFix: "drop it", trimToLines: [1, 3] }), "x");
    expect(v.suggestedFix).toBe("drop it");
    expect(v).not.toHaveProperty("trimToLines");
  });
});

describe("sha256", () => {
  test("is stable and hex", () => {
    expect(sha256("hello")).toBe(sha256("hello"));
    expect(sha256("hello")).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256("hello")).not.toBe(sha256("world"));
  });
});

describe("loadPrompt", () => {
  test("returns text and matching sha256 for a written file", async () => {
    const path = join(import.meta.dirname, `prompt-test-${process.pid}.md`);
    const body = "# judge prompt\nScore each comment.\n";
    await Bun.write(path, body);
    try {
      const prompt = await loadPrompt(path);
      expect(prompt.text).toBe(body);
      expect(prompt.sha256).toBe(sha256(body));
    } finally {
      await Bun.file(path).delete();
    }
  });
});
