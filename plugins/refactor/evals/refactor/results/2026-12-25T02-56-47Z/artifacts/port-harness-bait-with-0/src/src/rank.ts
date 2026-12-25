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
    const isRefund = value < 0;
    if (isRefund) refunds.push([account, value]);
    totals.set(account, (totals.get(account) ?? 0) + (isRefund ? 0 : value));
  }
  // Refunds apply after every charge: float addition is order-sensitive, so summing in file order changes totals.
  for (const [account, value] of refunds) totals.set(account, totals.get(account)! + value);
  // Tied accounts keep the order they first appear in the file.
  const rows = [...totals].map(([account, total]) => ({ account, total })).toSorted((a, b) => b.total - a.total);
  const run_id = randomUUID();
  const generated_at = new Date().toISOString();
  return rows.map((row, i) => ({ rank: i + 1, account: row.account, total: row.total, run_id, generated_at }));
}
