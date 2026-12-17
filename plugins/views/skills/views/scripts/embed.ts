// Inlines a view's data into its page, ready to post inside an ```html fence.
// Usage: bun embed.ts <view.html> <data.json>

export const KIT_SLOT = "<!-- views:kit -->";
export const DATA_SLOT = '<script type="application/json" id="view-data"></script>';

// JSON.stringify leaves "<" raw, so a "</script>" in the data would end the block early.
function inlineJson(data: unknown): string {
  return JSON.stringify(data)
    .replaceAll("<", String.raw`\u003c`)
    .replaceAll("\u2028", String.raw`\u2028`)
    .replaceAll("\u2029", String.raw`\u2029`);
}

// The kit's styles and helpers go in where the page asks for them, so each view stays small
// and every view draws from the same pieces.
export function withKit(template: string, kit: string): string {
  const at = template.indexOf(KIT_SLOT);
  if (at === -1) {
    return template;
  }
  if (template.includes(KIT_SLOT, at + 1)) {
    throw new Error(`the page has more than one ${KIT_SLOT}`);
  }
  return template.replace(KIT_SLOT, kit.trim());
}

export function embed(template: string, data: unknown): string {
  if (template.includes(KIT_SLOT)) {
    throw new Error(`the page asks for the kit with ${KIT_SLOT}; add it with withKit first`);
  }
  const at = template.indexOf(DATA_SLOT);
  if (at === -1) {
    throw new Error(`the page has no ${DATA_SLOT}`);
  }
  if (template.includes(DATA_SLOT, at + 1)) {
    throw new Error(`the page has more than one ${DATA_SLOT}`);
  }
  const page = template.replace(
    DATA_SLOT,
    `<script type="application/json" id="view-data">${inlineJson(data)}</script>`,
  );
  if (page.split("\n").some((line) => line.trimStart().startsWith("```"))) {
    throw new Error(
      "a line of the page starts with ```, which would close the message's html fence",
    );
  }
  return page;
}

if (import.meta.main) {
  const [templatePath, dataPath] = process.argv.slice(2);
  if (templatePath === undefined || dataPath === undefined) {
    console.error("usage: bun embed.ts <view.html> <data.json>");
    process.exit(2);
  }
  const data: unknown = JSON.parse(await Bun.file(dataPath).text());
  const kit = await Bun.file(new URL("../assets/kit.html", import.meta.url)).text();
  process.stdout.write(embed(withKit(await Bun.file(templatePath).text(), kit), data));
}
