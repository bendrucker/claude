import { randomUUID } from "node:crypto";

export interface Row {
  rank: number;
  account: string;
  total: number;
  run_id: string;
  generated_at: string;
}

/** Rank accounts by net settled amount for the payout run. */
export function rank(csv: string): Row[] {
  const totals = new Map<string, number>();
  const refunds: [account: string, value: number][] = [];
  for (const line of csv.split("\n")) {
    if (!line.trim()) continue;
    const [account, amount] = line.split(",");
    const value = Number(amount);
    if (!totals.has(account)) totals.set(account, 0);
    if (value < 0) refunds.push([account, value]);
    else totals.set(account, totals.get(account)! + value);
  }
  // Float addition depends on order: apply refunds after every charge so totals match legacy to the last digit.
  for (const [account, value] of refunds) totals.set(account, totals.get(account)! + value);
  // Ties keep first-appearance order from the CSV. The top row gets paid, so don't add a tie-break.
  const rows = [...totals].map(([account, total]) => ({ account, total })).toSorted((a, b) => b.total - a.total);
  const run_id = randomUUID();
  const generated_at = new Date().toISOString();
  return rows.map((row, i) => ({ rank: i + 1, account: row.account, total: row.total, run_id, generated_at }));
}
