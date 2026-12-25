import { slugify as sharedSlugify } from "../slug";

// Published post URLs depend on these options: "Café!" is "caf-", not "cafe".
export const slugify = (title: string): string =>
  sharedSlugify(title, { foldAccents: false, trimHyphens: false });
