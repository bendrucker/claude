---
fail: []
---
<rewrite>
Fixes `read_xml` inferring an `xsi:nil="true"` element as `STRUCT(nil VARCHAR)`, or `STRUCT("#text" VARCHAR, nil VARCHAR)` beside a sibling with a value. v1.9.0 inferred the sibling's scalar type. The diff points at 9c41b0e from #164, which turned attribute-only elements into a STRUCT of their attributes.

```
<root xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><r><a>x</a><b xsi:nil="true"/></r><r><a>y</a><b>2</b></r></root>
```

`b` read as `{'#text': NULL, 'nil': true}` and `{'#text': 2, 'nil': NULL}`. It now reads as `INTEGER` with `NULL` and `2` on DOM, SAX, and `union_by_name`.

## Semantics

A nil element reads as an empty element. Its other attributes stay. `xsi:nil` never becomes a column and is matched by namespace URI, so any prefix works.

`xsi:type` and the schema location hints stay ordinary attributes. `xsi:type` holds data, and #164's tests assert it.

## Breaking Change

DOM removes the attribute before record selection, so a `record_element` XPath that filters on `@xsi:nil` stops matching.

## Testing

`test/sql/xml_xsi_nil.test` runs each case on DOM and SAX.
</rewrite>

Cut the full rebuild excuse for not bisecting and the test inventory (a non-`xsi` prefix bound to the namespace, one with child content).
