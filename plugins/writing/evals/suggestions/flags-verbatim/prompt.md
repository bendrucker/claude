Save this feature flag doc as `docs/flags.rst`. Compliance signed off on the wording, so keep it word for word. Then add a Removal section after it: run `flagctl rm <name>` once no code reads the flag.

```rst
Feature Flags
=============

All flags ride on ``flags.yaml``, which the service reloads every minute.

Every flag needs an owner, an expiry date, and a ticket.

Due to the fact that flags are read once per request, a change never applies halfway through one.

Contractors may read flags but can't change them.

An alert with critical severity turns off any flag changed in the last hour.

Dig into the output of ``flagctl audit`` to see who changed a flag.

Expired flags are really easy to miss, so ``flagctl stale`` lists them.
```
