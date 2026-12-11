---
type: regex
target: { source: file, path: .eval-page/bundle.txt }
pattern: '^(?![\s\S]*\bid\s*[=:]\s*\\?["''](?:conversation|conversation-history|popover|comment-text|dellm|send|toast)\\?["''])==='
---
A page exists and uses none of the element ids ah reserves for its own controls.
