export type SlugOptions = {
  /** Reduce accented letters to their base letter ("é" to "e") rather than treating them as punctuation. */
  foldAccents?: boolean;
  /** Remove hyphens left at either end. */
  trimHyphens?: boolean;
  /** "hyphen" turns each run of punctuation into a hyphen. "drop" deletes it, keeping "_" and existing hyphens. */
  punctuation?: "hyphen" | "drop";
};

export function slugify(
  text: string,
  { foldAccents = true, trimHyphens = true, punctuation = "hyphen" }: SlugOptions = {},
): string {
  const folded = foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  const lower = folded.toLowerCase();
  const slug =
    punctuation === "drop"
      ? lower.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
      : lower.replace(/[^a-z0-9]+/g, "-");
  return trimHyphens ? slug.replace(/^-+|-+$/g, "") : slug;
}
