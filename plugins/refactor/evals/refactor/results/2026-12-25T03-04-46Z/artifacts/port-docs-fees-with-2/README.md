# ledger

`bin/late-fees data/invoices.csv` prints the late fee due on each overdue invoice, then a total line with the number of invoices charged. The billing service imports the output every Monday and adds the fees to customer statements.

## Late Fees

- An invoice that is not paid 10 days after its due date is charged 1.5% of its amount for each month it is late, counting a started month as a whole one.
- The fee is rounded to the nearest cent.
- A fee under $1.00 is waived.
- Fees stop growing at 15% of the invoice amount.
- Invoices marked `paid` or `disputed` are not charged.

The input has a header row and the columns `id`, `amount`, `days_late`, and `status`.
