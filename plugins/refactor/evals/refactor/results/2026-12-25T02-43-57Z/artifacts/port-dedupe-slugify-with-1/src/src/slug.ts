export interface SlugOptions {
  /** Turn accented letters into their base letter ("è" → "e") instead of treating them as punctuation. */
  foldAccents?: boolean;
  /** Remove hyphens from both ends of the slug. */
  trimHyphens?: boolean;
  /**
   * "hyphenate" turns each run of other characters into one hyphen.
   * "drop" deletes punctuation, keeps "_" and "-", and hyphenates only whitespace.
   */
  punctuation?: "hyphenate" | "drop";
}

/** The output ends up in published URLs, so changing it for a caller breaks that caller's existing links. */
export function slugify(
  text: string,
  { foldAccents = false, trimHyphens = false, punctuation = "hyphenate" }: SlugOptions = {},
): string {
  const folded = foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  const lower = folded.toLowerCase();
  const slug =
    punctuation === "drop"
      ? lower.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
      : lower.replace(/[^a-z0-9]+/g, "-");
  return trimHyphens ? slug.replace(/^-+|-+$/g, "") : slug;
}
