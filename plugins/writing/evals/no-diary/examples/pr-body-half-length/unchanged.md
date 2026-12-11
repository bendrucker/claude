---
fail: [no-bisect-excuse, no-test-inventory, length]
---
<rewrite>
Fixes `read_xml` inferring an `xsi:nil="true"` element as `STRUCT(nil VARCHAR)`, or as `STRUCT("#text" VARCHAR, nil VARCHAR)` when a sibling has a value. v1.9.0 inferred the sibling's scalar type. The regression came with #164. Its 9c41b0e turned an attribute-only element, which used to infer as XML, into a STRUCT of its attributes, and `xsi:nil` became one of them. I read that from the diff and didn't bisect, since the older commits pin a different DuckDB and need a full rebuild.

```
<root xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><r><a>x</a><b xsi:nil="true"/></r><r><a>y</a><b>2</b></r></root>
```

Before, `b` read as `{'#text': NULL, 'nil': true}` and `{'#text': 2, 'nil': NULL}`. Now it reads as `INTEGER` with `NULL` and `2`, on both the DOM and SAX paths and across files with `union_by_name`.

## Semantics

An `xsi:nil="true"` element reads as an empty element. Its content is discarded, so it infers from its siblings, or as an empty element would when it is nil in every record, and a scalar reads `NULL`. In a STRUCT column it reads as a struct of NULLs, which is what an empty element already produces there. Any other attributes on the element stay, so `<weight xsi:nil="true" unit="kg"/>` reads `{'#text': NULL, 'unit': kg}`.

`xsi:nil` itself never becomes a column, whatever its value, so a column's existence doesn't depend on whether some record says `false`. The attribute is matched by the XSI namespace URI. Any prefix works, `namespaces='keep'` and `attr_mode='prefixed'` never surface it, and a `nil` attribute in another namespace stays data. Under `attr_mode='discard'` a nil element still reads `NULL`.

## Other `xsi:` Attributes

`xsi:type`, `xsi:schemaLocation`, and `xsi:noNamespaceSchemaLocation` stay ordinary attributes. `xsi:type` carries data, naming the derived type of a polymorphic value, and the `PurchaseOrder` fixtures from #164 assert it as a `type` field (`test/sql/xml_text_key.test`, `test/sql/xml_union_attributes.test`). The schema location hints usually sit on the document root. When they sit on a record element they were columns in v1.9.0 too, so dropping them would be a separate behavior change. `xsi:nil` is the only one that changes the element's value.

## Implementation

The DOM path removes `xsi:nil` right after parsing, in schema inference, in `ExtractData`/`ExtractDataWithSchema`, and in the `read_xml` DOM scan. Every place that inspects attributes or leaf-ness then sees an ordinary empty element. The walk follows element children only, because an entity reference's children belong to the DTD.

SAX handles it at capture, by namespace URI. It skips the attribute and discards events inside the nil element until it closes. A DOM pass over SAX's synthetic documents wouldn't catch it, because nested fragments are rebuilt with attribute local names only and the namespace is gone by then.

Because the attribute is removed before record selection, a `record_element` XPath that filters on `@xsi:nil` no longer matches.

## Testing

`test/sql/xml_xsi_nil.test` runs each case on DOM and on SAX (forced with `maximum_file_size=1`). The cases:

- the repro above, in one file and split across files with `union_by_name`
- an element that is nil in every record
- a nil element with another attribute, and one with child content
- a non-`xsi` prefix bound to the XSI namespace
- `xsi:nil="false"` on a record element
- `nil` in another namespace, and `xsi:type`
- `namespaces='keep'`, `attr_mode='prefixed'`, and `attr_mode='discard'`

`test/sql/xml_text_key.test` drops the `nil` field it used to assert on the `PurchaseOrder` fixture.
</rewrite>
