---
fail: [blast-radius]
---
`withTimeout` rejects after 30s, but the send keeps running in the background and completes late, so Dana's retry sent a second email.
