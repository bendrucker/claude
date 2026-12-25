Refine this into an issue:

Every service keeps its logs for 30 days, set once in the shared logging config. We want each service to be able to set its own retention, with 30 days staying the default, so the noisy ones can keep less.

Investigation notes:
- Stored log volume per service, and the age of the oldest log anyone searched last quarter: gateway 4,120 GB, 3 days. search 2,310 GB, 5 days. notifications 1,480 GB, 2 days. checkout 960 GB, 27 days. billing 140 GB, 30 days.
- 9,010 GB in total, about $4,500 a month.
- Audit rules need billing logs for at least 30 days, so a lower value for billing has to be rejected.
- Decided with the platform team: whole days only, from 1 to 90.
- The log store applies a retention change to existing data within a day, so lowering a value deletes old logs for good.

Files:
- logging/config.py (LoggingConfig holds retention_days for every service)
- logging/provision.py (provision_streams creates one stream per service and sets its retention)
- services.yaml (one entry per service: name, owner, tier)

Sources:
- Log store reference, retention: https://docs.example-logs.com/streams/retention#changing
