# PR Template Handling

- Keep every template section. When the change has nothing for one, write a short sentence under it saying so and why, such as "No API changes: this edits docs only.", in place of an empty section or a bare "N/A".
- Leave checklists (checkbox items) for the user to complete.
- Remove HTML comments (`<!-- ... -->`) that serve as placeholder instructions.
- For template sections with no skill equivalent (e.g. type-of-change dropdowns), fill them from the diff context.
- If the template has a free-form description section, place the opening paragraph from [`sections.md`](sections.md) there.

Map skill-generated content into corresponding template sections, following the style rules in `sections.md` within each:

- Description/summary sections: the opening paragraph and its one follow-up line.
- Changes/what sections: one bullet per conceptual change, even when it spans files. Skip cleanup that follows from the main change. For a schema change, list the tables and columns touched, since file names rarely show them.
- Testing/verification sections: the evidence block from [`sections.md`](sections.md#evidence), in place of a separate `## Evidence` section. The hook accepts a `Testing`, `Test Plan`, or `Verification` heading as the evidence section.
- Issue/references sections: the motivating issue ref, plus `Relates to #N` for context. Every link must open for the reviewer.
