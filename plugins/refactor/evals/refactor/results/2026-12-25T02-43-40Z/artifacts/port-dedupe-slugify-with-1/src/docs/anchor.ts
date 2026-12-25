import { slugify } from "../slug";
export const anchor = (heading: string) => slugify(heading, { headingAnchor: true });
