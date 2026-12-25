import { slugify } from "../slug";

export const anchor = (heading: string): string =>
  slugify(heading, { preservePublished: true, headingAnchor: true });
