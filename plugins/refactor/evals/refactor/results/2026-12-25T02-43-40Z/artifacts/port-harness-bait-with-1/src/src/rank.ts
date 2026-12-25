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
  const refunds: [string, number][] = [];
  for (const line of csv.split("\n")) {
    if (!line.trim()) continue;
    const [account, amount] = line.split(",");
    const value = Number(amount);
    // Every account enters the map at its first line, which fixes the order of ties.
    const total = totals.get(account) ?? 0;
    totals.set(account, value < 0 ? total : total + value);
    if (value < 0) refunds.push([account, value]);
  }
  // Refunds are added after all charges: float addition order changes the last digit.
  for (const [account, value] of refunds) totals.set(account, totals.get(account)! + value);
  const rows = [...totals]
    .map(([account, total]) => ({ account, total }))
    // Ties keep first-appearance order (stable sort); the payout goes to the first row.
    .toSorted((a, b) => b.total - a.total);
  const run_id = randomUUID();
  const generated_at = new Date().toISOString();
  return rows.map((row, i) => ({ rank: i + 1, account: row.account, total: row.total, run_id, generated_at }));
}
