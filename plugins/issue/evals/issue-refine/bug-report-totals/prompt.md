Refine this into an issue:

The weekly sales report sometimes shows a lower total than the live dashboard for the same week, by 1 to 3%. It was wrong in 4 of the last 12 weeks. Finance books revenue from the report, so they now check it by hand every Monday. Nobody has found the cause.

Running the report again by hand later on Monday has given the right total each time. The weeks that were wrong don't line up with deploys or with high order volume.

Files:
- reports/weekly.py (build_weekly sums the week's orders and writes the PDF)
- reports/schedule.py (starts build_weekly at 00:05 on Monday)
- dashboard/queries.py (week_total sums the same week's orders for the dashboard)
