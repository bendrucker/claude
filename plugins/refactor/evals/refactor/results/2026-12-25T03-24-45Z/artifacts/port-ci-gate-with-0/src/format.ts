export interface TotalStyle {
  sep?: string;
  currency?: string;
}

/** One `payee<sep><currency>amount` line, the amount given in cents. */
export function formatTotal(payee: string, cents: number, style: TotalStyle = {}): string {
  return `${payee}${style.sep ?? ","}${style.currency ?? ""}${(cents / 100).toFixed(2)}`;
}
