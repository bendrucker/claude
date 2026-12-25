import { slugify } from "../slugify";
export const anchor = (heading: string) => slugify(heading, { deletePunctuation: true });
