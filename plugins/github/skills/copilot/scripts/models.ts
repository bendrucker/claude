import { z } from "zod";

/**
 * The account's model list. `copilot help config` is a catalog that still lists retired
 * models, while this list drops them and marks a model outside the plan with policy state
 * "disabled".
 */
const ModelList = z.looseObject({
  data: z.array(
    z.looseObject({
      id: z.string(),
      model_picker_enabled: z.boolean().optional().catch(undefined),
      policy: z
        .looseObject({ state: z.string().optional().catch(undefined) })
        .optional()
        .catch(undefined),
    }),
  ),
});
export type ModelList = z.infer<typeof ModelList>;

/** A bare word such as `terra` names a family. Anything else is an exact model name. */
export function isFamily(model: string): boolean {
  return /^[a-z]+$/.test(model);
}

/** `gpt-6.1-terra` → { family: "terra", version: [6, 1] }. Variants such as `-utility` do not match. */
export function parseModel(id: string): { family: string; version: number[] } | null {
  const match = id.match(/^gpt-(\d+(?:\.\d+)*)-([a-z]+)$/);
  const [, version, family] = match ?? [];
  if (version === undefined || family === undefined) {
    return null;
  }
  return { family, version: version.split(".").map(Number) };
}

function compareVersions(a: number[], b: number[]): number {
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

/** Usable models of one family, newest first. */
export function familyModels(list: ModelList, family: string): string[] {
  return list.data
    .filter((model) => model.model_picker_enabled !== false && model.policy?.state !== "disabled")
    .flatMap((model) => {
      const parsed = parseModel(model.id);
      return parsed?.family === family ? [{ id: model.id, version: parsed.version }] : [];
    })
    .toSorted((a, b) => compareVersions(b.version, a.version))
    .map((model) => model.id);
}

/**
 * The model to run first and the one fallback, if any: a family's two newest usable models,
 * or an exact name followed by the newest other model of its family. Empty when the account
 * cannot use any model of the family.
 */
export function modelCandidates(requested: string, list: ModelList): string[] {
  if (isFamily(requested)) {
    return familyModels(list, requested).slice(0, 2);
  }
  const family = parseModel(requested)?.family;
  const fallback =
    family === undefined ? undefined : familyModels(list, family).find((id) => id !== requested);
  return fallback === undefined ? [requested] : [requested, fallback];
}

/** Copilot fails this way before inference, charging nothing, when the account lacks the model. */
export function isUnavailableModel(output: string): boolean {
  return /Model "[^"]+" is not available/.test(output);
}

export async function fetchModels(apiBase: string, token: string): Promise<ModelList> {
  const response = await fetch(`${apiBase}/models`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`GET ${apiBase}/models returned ${response.status}.`);
  }
  return ModelList.parse(await response.json());
}
