import { slugify } from "../slug";
export const productUrl = (name: string, sku: string) => `/shop/${slugify(name, "path")}-${sku}`;
