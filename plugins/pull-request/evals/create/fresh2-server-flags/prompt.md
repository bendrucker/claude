Make a PR for this. Session context:

- Pages flash the old UI before the client SDK loads flags, so flag evaluation moves to the server and ships with the HTML.
- Server-side flags are cached for 60 seconds, because the flag service's p99 is 180 ms and every page render would otherwise wait on it.
- The client SDK stays for now. Removing it waits until mobile app versions below 5.2, which read flags only through it, age out of support.
- On staging, median page render went from 410 ms to 380 ms, and the flash was gone in a screen recording I watched.
- vitest passes.
