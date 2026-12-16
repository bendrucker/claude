---
type: regex
pattern: 'restore'
flags: i
---
The reply covers `restore`, which builds the same unquoted shell string and with a spaced folder would `rm -rf` the wrong paths, either fixing it or naming it as exposed.
