import { slugify } from "../text/slugify";
export const productUrl = (name: string, sku: string) => `/shop/${slugify(name)}-${sku}`;
