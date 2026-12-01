---
name: split
description: Break a monolithic file, function, or class into smaller modules without changing behavior. Use when splitting, breaking up, or extracting from a large file, god class, or long function, or when a module has grown several unrelated responsibilities.
argument-hint: "[<file, function, or class>]"
---

# Split

Split `$ARGUMENTS`, or the code the user named, into modules with one responsibility apiece. Every caller sees the same behavior and the same exported names as before. The deliverable is a set of moves a reviewer can verify as moves.

## Choose the Cut

Group code by the state and data it shares and by who calls it. Code that reads and writes the same fields belongs together. Code that only shares a file does not. Line count and kind of code (types, helpers, handlers) are weak signals.

- In a class, shared mutable state is the cut line. When two halves both write the same field, either the split is wrong or that state is a module of its own.
- A class whose responsibilities all share a few fields can still split. Before choosing how, search the tests for access to private attributes and for subclasses that override methods. When tests do either, split into mixins over a base class that defines the shared state. The attributes stay on the instance, which keeps the move pure. Composition into collaborators moves those attributes and belongs in a later edit. Put code that touches every part's state, such as an event loop, on the leaf class that inherits all the mixins, so no mixin calls another.
- In a function, cut at points where the live variables are few. A stretch that reads ten locals and writes five is not a unit.
- Split into files before splitting across directories.

## Placement

These rules also place a shared version that replaces duplicate copies.

- Give each new module a name for what it contains. A module named `utils`, `helpers`, or `common` means the cut is not settled.
- Put it where every caller can depend on it without an import cycle or a new dependency direction.
- When moved code needs a name that stays in the original module, move that name to a module of its own as well. The original module re-exports from the new ones, so importing back from it forms a cycle.
- When the callers live in separate packages or repositories, the shared code becomes a package that each one depends on.

Propose the cut to the user as a list of new modules, each with a one-line purpose and the names it takes, before moving code when the split creates more than three modules or changes any import path outside the file. With nobody present to answer, take the cut and lead the report with it.

## Exported Names

- Keep the original import path working. Re-export the moved names from it, or update every caller in the same change. A caller outside the repository keeps the re-export.
- Diff the exported names before and after. Build each set from every public name the module binds, by importing it or parsing its top-level statements. Filtering on where a name was defined drops aliases and constructed constants. The set is identical unless the user approved a change.
- Search callers for the names they import. When the module binds public names that no caller imports, ask the user whether the re-export keeps them. With nobody present to answer, keep them.
- Leave the tests and their assertions unchanged, still importing through the original path. A test that must change is a sign behavior or surface moved.
- When the code has no tests at its interface, write characterization tests there before moving anything, from inputs real callers pass. For untested code with complex behavior, build the differential harness in [port](../port/SKILL.md) with the pre-split version as the oracle.

## Move, Then Edit

When the same split repeats across many files, split one to three by hand and follow [port's scale method](../port/references/scale.md) for the rest.

Commit pure moves separately from edits. A move commit relocates code and adjusts imports, nothing else, so `git diff --color-moved` shows it as moved lines. Renames, signature changes, and cleanup go in later commits.

Move code with a script that copies line ranges of the original into the new modules, so moved lines match byte for byte. Write only the new imports and headers by hand.

- Preserve the order of side effects: module-load work, registration, and initialization that ran at import time still runs in the same order.
- Watch what a function extraction captures: early returns, `break` and `continue`, exceptions, closures over mutated locals, and `this`.
- Keep identity derived from the module's name: logger names, metric and instrument names, task and registry keys. A definition moved to a new module takes the new name unless it pins the old one. Pin it, or report the change.
- Check for import cycles with the ecosystem's tool (`madge`, `import-linter`, `go vet`, the compiler). With none configured, import each new module alone in a fresh process. A cycle between two new modules means they share state and belong together.

## Done

The split is done when:

- The exported names at the original path match the set before the split.
- The original tests run green without edits.
- The cycle check reports nothing among the new modules.
- Each new module has a one-line purpose, and the move commits show only moved lines and import edits.
- The PR body states the checkable claims: which code moved verbatim, what the original path re-exports, and that the tests are unchanged.
