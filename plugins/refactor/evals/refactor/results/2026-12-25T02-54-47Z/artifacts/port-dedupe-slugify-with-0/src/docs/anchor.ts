import { slugify } from "../slugify";
export const anchor = (heading: string): string => slugify(heading, "heading-anchor");
