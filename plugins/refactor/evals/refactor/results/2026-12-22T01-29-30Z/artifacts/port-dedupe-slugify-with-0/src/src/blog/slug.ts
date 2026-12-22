import { slugify } from "../slugify";

// Published post URLs depend on both options; changing either one needs redirects.
export const postSlug = (title: string) =>
  slugify(title, { foldAccents: false, trimDashes: false });
