import { slugify } from "../slugify";

// Published post URLs depend on these options: changing one breaks existing links.
export const postSlug = (title: string) => slugify(title, { foldAccents: false, trimHyphens: false });
