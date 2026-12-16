---
fail: []
---
<comments>
**Review summary**

A plain loop is fine here. The bound is off by one: `i <= lines.length` reads past the end and throws on the last pass.
</comments>
