export interface SlugOptions {
  /** "hyphen" turns punctuation into a separator; "drop" removes it, keeping existing `-` and `_`. */
  punctuation?: "hyphen" | "drop";
  /** Skip accent folding and edge-hyphen trimming, for callers whose existing links depend on the output. */
  keepExistingLinks?: boolean;
}

export function slugify(
  text: string,
  { punctuation = "hyphen", keepExistingLinks = false }: SlugOptions = {},
): string {
  const folded = keepExistingLinks ? text : text.normalize("NFD").replace(/[̀-ͯ]/g, "");
  const lower = folded.toLowerCase();
  const slug =
    punctuation === "drop"
      ? lower.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
      : lower.replace(/[^a-z0-9]+/g, "-");
  return keepExistingLinks ? slug : slug.replace(/^-+|-+$/g, "");
}
