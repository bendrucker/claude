# Greptile Credits

Where credits come from, how the balance is tracked, and when to change the gate.

## Two Pools

- A public repository with an open source license has its own monthly pool. Its hosted and CLI reviews both draw it down, and it stops at zero unless paid overflow is on.
- Every other repository spends the account's credits, a one-time grant with no refill.

`credits.ts` works out which pool the current repository draws on and sets the gate from that one.

## The Balance

Greptile shows the balance only on its dashboard. The script starts from a reading I give it and subtracts what each later review was charged, as listed by the server. Ask me for the **Standard credits** figure under Settings → Billing, then record it:

```
credits.ts checkpoint --balance <credits>
```

- `--refill-day <day>`: the day of the month the open source pools refill. Without it, the script counts the trailing 30 days.
- `--new-grant`: restart the budget from this balance, after a top-up or a new grant.
- `--through <date>`: the day the credits must last to. Default: a year from the grant.

The dashboard also shows **Open-source credits**, which appears to be the monthly pools of every connected public repository added together. Budget each repository from its own pool instead, because a review is skipped once that one is empty.

Each reading prints the drift from what the script expected. Report a drift above 10 credits, since something is spending outside the review list. The script can't see TREX or security runs, a pool larger than 100, or paid overflow.

## Recalibration

Run `credits.ts history` when changing the gate, which lives in `GATES` in the script. Raise the size bars when a month skips reviews at a limit. Lower them when a month ends with over half its open source pool unspent. Repeat reviews should stay under a quarter of the total.
