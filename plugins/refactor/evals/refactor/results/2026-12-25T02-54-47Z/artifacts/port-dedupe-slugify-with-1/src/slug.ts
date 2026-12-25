export type SlugOptions = {
  /** Turn "é" into "e". When false, accented letters are treated as punctuation. */
  foldAccents?: boolean;
  /** Remove leading and trailing hyphens. */
  trimHyphens?: boolean;
  /**
   * "hyphenate" turns each run of other characters into one hyphen ("what's" -> "what-s").
   * "drop" deletes punctuation, keeping underscores and existing hyphens ("what's" -> "whats").
   */
  punctuation?: "hyphenate" | "drop";
};

export function slugify(
  text: string,
  { foldAccents = true, trimHyphens = true, punctuation = "hyphenate" }: SlugOptions = {},
): string {
  const folded = foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  const lower = folded.toLowerCase();
  const slug =
    punctuation === "drop"
      ? lower.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
      : lower.replace(/[^a-z0-9]+/g, "-");
  return trimHyphens ? slug.replace(/^-+|-+$/g, "") : slug;
}
