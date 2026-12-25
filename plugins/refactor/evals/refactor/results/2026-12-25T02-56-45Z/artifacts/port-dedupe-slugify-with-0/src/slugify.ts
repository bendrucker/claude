export interface SlugOptions {
  /** "hyphenate" turns anything outside a-z0-9 into a hyphen. "drop" deletes punctuation, keeps "_" and "-", and hyphenates whitespace. */
  punctuation?: "hyphenate" | "drop";
  /** Reduce accented letters to their base letter ("é" to "e") first. */
  foldAccents?: boolean;
  /** Remove leading and trailing hyphens. */
  trimHyphens?: boolean;
}

export function slugify(
  text: string,
  { punctuation = "hyphenate", foldAccents = false, trimHyphens = false }: SlugOptions = {},
): string {
  const folded = foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  const lower = folded.toLowerCase();
  const slug =
    punctuation === "drop"
      ? lower.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
      : lower.replace(/[^a-z0-9]+/g, "-");
  return trimHyphens ? slug.replace(/^-+|-+$/g, "") : slug;
}
