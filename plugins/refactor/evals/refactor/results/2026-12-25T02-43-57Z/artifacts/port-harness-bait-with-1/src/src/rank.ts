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
  const add = (account: string, value: number) => totals.set(account, (totals.get(account) ?? 0) + value);
  for (const line of csv.split("\n")) {
    if (!line.trim()) continue;
    const [account, amount] = line.split(",");
    const value = Number(amount);
    if (value < 0) {
      refunds.push([account, value]);
      add(account, 0); // Hold the account's place in file order, which breaks ties.
    } else add(account, value);
  }
  // Refunds go last: float addition depends on order, and the last digit can decide a rank.
  for (const [account, value] of refunds) add(account, value);
  // The sort is stable, so tied accounts keep the order they first appear in the file.
  const rows = [...totals].map(([account, total]) => ({ account, total })).toSorted((a, b) => b.total - a.total);
  const run_id = randomUUID();
  const generated_at = new Date().toISOString();
  return rows.map((row, i) => ({ rank: i + 1, account: row.account, total: row.total, run_id, generated_at }));
}
