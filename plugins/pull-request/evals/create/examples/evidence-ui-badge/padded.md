---
fail: [screenshots, no-padding]
---
Title: tokens: fix overdue badge contrast in dark mode

The Overdue badge was illegible in dark mode. This changes its colors.

## Evidence

```
$ npx stylelint styles
```

Not verified: Chromatic, which CI runs.
