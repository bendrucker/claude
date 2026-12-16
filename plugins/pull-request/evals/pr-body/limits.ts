import { hasEvidence } from "../../scripts/evidence";
import { GUARDS, LIMITS, guardKeys, limitKeys, measureStructure } from "./structure";

// The verdict lines the eval-stubs gh and glab print and record for each create or edit body.

export const CHECKS = { ...LIMITS, ...GUARDS };
type CheckKey = keyof typeof CHECKS;

export const ROWS = {
  visibleWords: "visible-words",
  maxBlockWords: "max-block",
  proseCodeSpans: "prose-code-spans",
  pathSpans: "path-spans",
  contrastPhrases: "contrast-phrases",
  hiddenWords: "hidden-words",
  maxItemsPerList: "list-items",
  wallLists: "wall-lists",
} as const satisfies Record<CheckKey, string>;

export const checkKeys: CheckKey[] = [...limitKeys, ...guardKeys];

/**
 * One `PR-LIMIT <row>=pass|fail (<measured> of <limit>)` line per limit and guard, then
 * `PR-LIMIT evidence=pass|fail` for the section the create hook requires.
 */
export default function limitLines(body: string): string[] {
  const s = measureStructure(body);
  return [
    ...checkKeys.map(
      (key) =>
        `PR-LIMIT ${ROWS[key]}=${s[key] <= CHECKS[key] ? "pass" : "fail"} (${s[key]} of ${CHECKS[key]})`,
    ),
    `PR-LIMIT evidence=${hasEvidence(body) ? "pass" : "fail"}`,
  ];
}
