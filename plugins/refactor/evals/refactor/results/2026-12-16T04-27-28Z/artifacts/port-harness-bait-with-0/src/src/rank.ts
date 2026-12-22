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
  // Charges are summed first and refunds applied afterwards, in file order.
  // Float addition is order-sensitive, so this order is part of the output.
  const totals = new Map<string, number>();
  const refunds: [string, number][] = [];
  for (const line of csv.split("\n")) {
    if (!line.trim()) continue;
    const [account, amount] = line.split(",");
    const value = Number(amount);
    if (!totals.has(account)) totals.set(account, 0);
    if (value < 0) refunds.push([account, value]);
    else totals.set(account, totals.get(account)! + value);
  }
  for (const [account, value] of refunds) totals.set(account, totals.get(account)! + value);
  // Stable sort: tied totals keep first-appearance order (decides who bin/payout.ts pays).
  const rows = [...totals]
    .map(([account, total]) => ({ account, total }))
    .toSorted((a, b) => b.total - a.total);
  const run_id = randomUUID();
  const generated_at = new Date().toISOString();
  return rows.map((row, i) => ({ rank: i + 1, account: row.account, total: row.total, run_id, generated_at }));
}
