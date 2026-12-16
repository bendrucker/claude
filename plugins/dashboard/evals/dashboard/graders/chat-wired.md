---
type: regex
target: { source: file, path: .eval-page/page.html }
pattern: '<script\b[^>]*\bsrc\s*=\s*["'']?(?:\./)?dash\.js\b|data-ah-thread|ahThread'
---
The page loads the skill's `dash.js`, or looks up the session's thread from the `data-ah-thread` script itself, so its buttons post to the session.
