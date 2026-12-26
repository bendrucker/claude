export interface SlugifyOptions {
  /** Turn accented letters into their base letter ("è" becomes "e") instead of treating them as punctuation. */
  foldAccents?: boolean;
  /** Remove dashes from both ends of the slug. */
  trimDashes?: boolean;
  /**
   * "dash" turns each run of characters outside a-z and 0-9 into one dash.
   * "drop" deletes punctuation, keeps "_" and "-", and turns only whitespace into dashes.
   */
  punctuation?: "dash" | "drop";
}

export function slugify(
  text: string,
  { foldAccents = true, trimDashes = true, punctuation = "dash" }: SlugifyOptions = {},
): string {
  const folded = foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  const lower = folded.toLowerCase();
  const slug =
    punctuation === "drop"
      ? lower.replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
      : lower.replace(/[^a-z0-9]+/g, "-");
  return trimDashes ? slug.replace(/^-+|-+$/g, "") : slug;
}
