// Regional tax rates and the lookup counter they share.
const TAX: Record<string, number> = { CA: 0.0725, NY: 0.04, OR: 0 };
let taxLookups = 0;

export function taxRate(region: string): number {
  taxLookups++;
  if (!(region in TAX)) throw new Error(`no tax rate for ${region}`);
  return TAX[region];
}

export function taxLookupCount() {
  return taxLookups;
}
