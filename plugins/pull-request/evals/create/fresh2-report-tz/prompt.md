Create the PR. From the session:

- Scheduled reports fire at the set hour in UTC, so a Berlin team's 8:00 report arrives at 9:00 or 10:00.
- Schedules now run in a time zone stored on the schedule.
- The zone lives on the schedule and not the user, because shared schedules belong to a team whose members sit in different zones.
- Resending last week's mistimed reports is not done. It waits on support confirming which customers want a resend.
- With the clock set to 07:59 Europe/Berlin in the console, the next run came out as 08:00 Berlin time.
- rubocop and rspec pass in CI.
