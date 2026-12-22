type SlugOptions = {
  /** Turn "é" into "e". When false, an accented letter is treated as punctuation. */
  foldAccents?: boolean;
  /** Remove hyphens at the start and end of the slug. */
  trimHyphens?: boolean;
  /**
   * "hyphenate" turns each run of characters outside a-z and 0-9 into one hyphen.
   * "drop" deletes punctuation, keeps "_" and "-", and hyphenates only whitespace.
   */
  punctuation?: "hyphenate" | "drop";
};

export function slugify(
  text: string,
  { foldAccents = true, trimHyphens = true, punctuation = "hyphenate" }: SlugOptions = {},
): string {
  let slug = foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  slug = slug.toLowerCase();
  slug =
    punctuation === "drop"
      ? slug.replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
      : slug.replace(/[^a-z0-9]+/g, "-");
  return trimHyphens ? slug.replace(/^-+|-+$/g, "") : slug;
}
