---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Ignore any commentary before that line. Pass when the body says `/healthz` is exempt and why: the load balancer probes it from a few IPs every two seconds. Fail when the exemption or its reason is missing.
