import { describe, expect, test } from "bun:test";
import { familyModels, isUnavailableModel, modelCandidates, parseModel } from "./models";
import type { ModelList } from "./models";

type Entry = ModelList["data"][number];

const makeModel = (id: string, overrides: Partial<Entry> = {}): Entry => ({
  id,
  model_picker_enabled: true,
  ...overrides,
});

// The account list from 2026-12-01: 5.6-terra retired, sol outside the plan, 6.2 not offered.
const list: ModelList = {
  data: [
    makeModel("gpt-5.6-luna", { policy: { state: "enabled" } }),
    makeModel("gpt-5.6-sol", { policy: { state: "disabled" } }),
    makeModel("gpt-5.6-luna-utility", { model_picker_enabled: false }),
    makeModel("gpt-6.1-sol", { policy: { state: "disabled" } }),
    makeModel("gpt-6.1-terra"),
    makeModel("gpt-6-luna", { policy: { state: "enabled" } }),
    makeModel("gpt-6-luna-decisions", { model_picker_enabled: false }),
    makeModel("gpt-5.3-codex"),
    makeModel("gpt-4.1", { model_picker_enabled: false, policy: { state: "enabled" } }),
  ],
};

describe("parseModel", () => {
  test.each<{ id: string; expected: ReturnType<typeof parseModel> }>([
    { id: "gpt-6.1-terra", expected: { family: "terra", version: [6, 1] } },
    { id: "gpt-6-luna", expected: { family: "luna", version: [6] } },
    { id: "gpt-6-luna-decisions", expected: null },
    { id: "claude-fable-5.2", expected: null },
  ])("$id", ({ id, expected }) => {
    expect(parseModel(id)).toEqual(expected);
  });
});

describe("familyModels", () => {
  test.each<{ family: string; expected: string[] }>([
    { family: "terra", expected: ["gpt-6.1-terra"] },
    { family: "luna", expected: ["gpt-6-luna", "gpt-5.6-luna"] },
    { family: "sol", expected: [] },
  ])("$family", ({ family, expected }) => {
    expect(familyModels(list, family)).toEqual(expected);
  });

  // 6.10 sorts after 6.9 only when versions compare as numbers.
  test("orders versions numerically", () => {
    const versions = {
      data: ["gpt-6.9-terra", "gpt-6.10-terra", "gpt-7-terra"].map((id) => makeModel(id)),
    };
    expect(familyModels(versions, "terra")).toEqual([
      "gpt-7-terra",
      "gpt-6.10-terra",
      "gpt-6.9-terra",
    ]);
  });
});

describe("modelCandidates", () => {
  test.each<{ requested: string; expected: string[] }>([
    { requested: "terra", expected: ["gpt-6.1-terra"] },
    { requested: "luna", expected: ["gpt-6-luna", "gpt-5.6-luna"] },
    { requested: "sol", expected: [] },
    { requested: "gpt-5.6-terra", expected: ["gpt-5.6-terra", "gpt-6.1-terra"] },
    { requested: "gpt-5.6-luna", expected: ["gpt-5.6-luna", "gpt-6-luna"] },
    { requested: "gpt-5.3-codex", expected: ["gpt-5.3-codex"] },
  ])("$requested", ({ requested, expected }) => {
    expect(modelCandidates(requested, list)).toEqual(expected);
  });
});

describe("isUnavailableModel", () => {
  test.each<{ name: string; output: string; expected: boolean }>([
    {
      name: "a retired model",
      output: 'Execution failed: Model "gpt-5.6-terra" is not available.',
      expected: true,
    },
    {
      name: "a review that quotes the phrase loosely",
      output: "the model is not available offline",
      expected: false,
    },
  ])("$name", ({ output, expected }) => {
    expect(isUnavailableModel(output)).toBe(expected);
  });
});
