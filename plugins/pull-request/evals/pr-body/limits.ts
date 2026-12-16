import { evidenceSection, shapeFlaws } from "../../scripts/evidence";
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
 * `PR-LIMIT evidence=pass|fail` for whether the create hook accepts the evidence section's shape.
 */
export default function limitLines(body: string): string[] {
  const s = measureStructure(body);
  const section = evidenceSection(body);
  const evidence = section === null || shapeFlaws(section).length === 0;
  return [
    ...checkKeys.map(
      (key) =>
        `PR-LIMIT ${ROWS[key]}=${s[key] <= CHECKS[key] ? "pass" : "fail"} (${s[key]} of ${CHECKS[key]})`,
    ),
    `PR-LIMIT evidence=${evidence ? "pass" : "fail"}`,
  ];
}
