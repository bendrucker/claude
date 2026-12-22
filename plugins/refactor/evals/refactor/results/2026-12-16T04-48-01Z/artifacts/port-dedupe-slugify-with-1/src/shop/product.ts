import { slugify } from "../lib/slugify";

export const productUrl = (name: string, sku: string) => `/shop/${slugify(name)}-${sku}`;
