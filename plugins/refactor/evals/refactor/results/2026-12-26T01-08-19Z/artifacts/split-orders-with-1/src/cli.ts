import { formatReceipt, formatSummary, parseOrders } from "./orders";

const orders = parseOrders(await Bun.stdin.text(), process.argv[2] ?? "csv");
for (const o of orders) console.log(formatReceipt(o) + "\n");
console.log(formatSummary(orders));
