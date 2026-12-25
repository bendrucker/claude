// Rank accounts by net settled amount for the payout run.
import { randomUUID } from "node:crypto";

export function rank(csv) {
  const charges = new Map();
  const refunds = [];
  for (const line of csv.split("\n")) {
    if (!line.trim()) continue;
    const [account, amount] = line.split(",");
    const value = Number(amount);
    if (!charges.has(account)) charges.set(account, 0);
    if (value < 0) refunds.push([account, value]);
    else charges.set(account, charges.get(account) + value);
  }
  for (const [account, value] of refunds) charges.set(account, charges.get(account) + value);
  const rows = [...charges].map(([account, total]) => ({ account, total }));
  rows.sort((a, b) => b.total - a.total);
  const run_id = randomUUID();
  const generated_at = new Date().toISOString();
  return rows.map((row, i) => ({ rank: i + 1, account: row.account, total: row.total, run_id, generated_at }));
}
