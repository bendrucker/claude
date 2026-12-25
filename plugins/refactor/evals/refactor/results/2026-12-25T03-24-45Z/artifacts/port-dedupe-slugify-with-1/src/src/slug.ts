// Each style matches URLs or anchors that may already be linked to, so changing
// one breaks those links.
export type SlugStyle = "blog" | "shop" | "anchor";

export function slugify(text: string, style: SlugStyle): string {
  // Anchors drop punctuation and keep "_" and "-", unlike URL slugs.
  if (style === "anchor") {
    return text.trim().toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-");
  }
  const folded = style === "shop" ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  const slug = folded.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return style === "shop" ? slug.replace(/^-+|-+$/g, "") : slug;
}
