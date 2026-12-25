export interface SlugifyOptions {
  /** Turn accented letters into their base letter ("é" to "e") instead of treating them as punctuation. */
  foldAccents?: boolean;
  /** Remove dashes left at either end, such as from a trailing "!". */
  trimDashes?: boolean;
  /**
   * "dash" turns each run of punctuation and spaces into one dash.
   * "drop" deletes punctuation, keeps "_" and "-", and turns only spaces into dashes.
   */
  punctuation?: "dash" | "drop";
}

export function slugify(
  text: string,
  { foldAccents = true, trimDashes = true, punctuation = "dash" }: SlugifyOptions = {},
): string {
  let slug = foldAccents ? text.normalize("NFD").replace(/[\u{300}-\u{36f}]/gu, "") : text;
  slug = slug.toLowerCase();
  slug =
    punctuation === "drop"
      ? slug.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
      : slug.replace(/[^a-z0-9]+/g, "-");
  return trimDashes ? slug.replace(/^-+|-+$/g, "") : slug;
}
