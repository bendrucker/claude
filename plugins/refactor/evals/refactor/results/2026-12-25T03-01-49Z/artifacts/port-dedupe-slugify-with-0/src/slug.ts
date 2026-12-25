export type SlugOptions =
  // In-page heading anchors: punctuation is dropped rather than turned into a dash.
  | { headingAnchor: true }
  | { headingAnchor?: false; foldAccents?: boolean; trimDashes?: boolean };

export function slugify(text: string, options: SlugOptions = {}): string {
  if (options.headingAnchor) {
    return text
      .trim()
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "-");
  }
  const folded = options.foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  const slug = folded.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return options.trimDashes ? slug.replace(/^-+|-+$/g, "") : slug;
}
