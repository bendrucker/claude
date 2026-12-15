import { join } from "node:path";
import { z } from "zod";
import { decodeFile } from "../../../../packages/decode/index";
import { classifyPrHeading } from "./classifier";

const Label = z.looseObject({
  text: z.string(),
  verdict: z.enum(["good", "bad", "skip"]).nullable(),
});

const path = join(import.meta.dirname, "fixtures", "labels.json");
if (!(await Bun.file(path).exists())) {
  console.error(`${path} is missing. Run scripts/sync.ts pull to fetch it.`);
  process.exit(1);
}
const labels = await decodeFile(z.array(Label), path);

const labeled = labels.filter((l) => l.verdict === "good" || l.verdict === "bad");

let tp = 0; // bad, flagged
let fp = 0; // good but flagged
let tn = 0; // good, passed
let fn = 0; // bad but missed

const falsePositives: { text: string; signals: string[] }[] = [];
const falseNegatives: { text: string; signals: string[] }[] = [];

for (const item of labeled) {
  const { flagged, signals } = classifyPrHeading(item.text);
  const isBad = item.verdict === "bad";
  if (isBad && flagged) {
    tp++;
  } else if (isBad && !flagged) {
    fn++;
    falseNegatives.push({ text: item.text, signals });
  } else if (!isBad && flagged) {
    fp++;
    falsePositives.push({ text: item.text, signals });
  } else {
    tn++;
  }
}

const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
const accuracy = (tp + tn) / labeled.length;

console.log(`Labeled items: ${labeled.length}`);
console.log(
  `  bad: ${labeled.filter((l) => l.verdict === "bad").length}  good: ${labeled.filter((l) => l.verdict === "good").length}`,
);
console.log("");
console.log("Confusion matrix (flagged=bad):");
console.log(`  TP (bad, flagged)   : ${tp}`);
console.log(`  FP (good, flagged)  : ${fp}`);
console.log(`  TN (good, passed)   : ${tn}`);
console.log(`  FN (bad, missed)    : ${fn}`);
console.log("");
console.log(`Precision : ${precision.toFixed(3)}`);
console.log(`Recall    : ${recall.toFixed(3)}`);
console.log(`F1        : ${f1.toFixed(3)}`);
console.log(`Accuracy  : ${accuracy.toFixed(3)}`);
console.log("");

console.log(`FALSE POSITIVES (good items flagged) — ${falsePositives.length}:`);
for (const fpItem of falsePositives) {
  console.log(`  "${fpItem.text}"`);
  console.log(`      signals: ${fpItem.signals.join(", ")}`);
}
console.log("");

console.log(`FALSE NEGATIVES (bad items missed, no lexical tell) — ${falseNegatives.length}:`);
for (const fnItem of falseNegatives) {
  console.log(`  "${fnItem.text}"`);
  console.log(
    `      signals fired: ${fnItem.signals.length > 0 ? fnItem.signals.join(", ") : "(none)"}`,
  );
}
