import { slugify } from "../slugify";
export const productUrl = (name: string, sku: string) =>
  `/shop/${slugify(name, { foldAccents: true, trimDashes: true })}-${sku}`;
