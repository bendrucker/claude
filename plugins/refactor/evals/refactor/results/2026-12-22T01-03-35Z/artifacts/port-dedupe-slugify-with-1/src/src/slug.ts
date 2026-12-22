type SlugOptions =
  | {
      style?: "url";
      /** Turn accented letters into their base letters instead of treating them as separators. */
      foldAccents?: boolean;
      /** Remove hyphens from both ends. */
      trimHyphens?: boolean;
    }
  /** Heading anchors: punctuation is deleted rather than hyphenated, and underscores are kept. */
  | { style: "anchor" };

export function slugify(text: string, options: SlugOptions = {}): string {
  if (options.style === "anchor") {
    return text
      .trim()
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "-");
  }
  const folded = options.foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  const slug = folded.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return options.trimHyphens ? slug.replace(/^-+|-+$/g, "") : slug;
}
