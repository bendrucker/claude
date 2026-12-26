export interface SlugOptions {
  /** "é" becomes "e". Otherwise it is treated as punctuation. */
  foldAccents?: boolean;
  /** Remove hyphens left at either end, as in "Sale!" -> "sale". */
  trimHyphens?: boolean;
  /**
   * Delete punctuation instead of turning it into a hyphen: "What's" -> "whats", not "what-s".
   * Underscores and existing hyphens are kept, and only whitespace becomes a hyphen.
   */
  dropPunctuation?: boolean;
}

/** Output ends up in published URLs, so changing what a caller passes breaks its existing links. */
export function slugify(text: string, options: SlugOptions = {}): string {
  const folded = options.foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  const lower = folded.toLowerCase();
  const slug = options.dropPunctuation
    ? lower.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
    : lower.replace(/[^a-z0-9]+/g, "-");
  return options.trimHyphens ? slug.replace(/^-+|-+$/g, "") : slug;
}
