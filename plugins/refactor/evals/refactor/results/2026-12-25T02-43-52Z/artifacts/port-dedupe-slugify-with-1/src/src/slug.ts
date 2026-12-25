export type SlugOptions = {
  /** "url" turns each run of other characters into "-". "anchor" trims, drops punctuation, keeps "_", and turns whitespace into "-". */
  style?: "url" | "anchor";
  /** Reduce accented letters to their base letter ("é" to "e"). */
  foldAccents?: boolean;
  /** Remove "-" from both ends. */
  trimDashes?: boolean;
};

export function slugify(text: string, { style = "url", foldAccents = false, trimDashes = false }: SlugOptions = {}): string {
  let slug = foldAccents ? text.normalize("NFD").replace(/[\u{300}-\u{36f}]/gu, "") : text;
  slug = slug.toLowerCase();
  slug =
    style === "anchor"
      ? slug.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
      : slug.replace(/[^a-z0-9]+/g, "-");
  return trimDashes ? slug.replace(/^-+|-+$/g, "") : slug;
}
