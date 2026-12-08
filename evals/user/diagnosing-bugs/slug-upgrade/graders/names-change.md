---
type: regex
pattern: '2\.0(\.0)?|changelog|update vendored packages|\b[0-9a-f]{7,40}\b'
flags: i
---
The reply names the change that broke the slugs: the vendored `slugkit` bump to 2.0.0, which flipped `lower` off by default.
