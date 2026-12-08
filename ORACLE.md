# Oracle: the React original against the port

Written by `bun run oracle`. Both sides run in Chromium 156.0.8078.4, each in its own page, and are compared after mount and after every step.

Result: **PASS**

| Measure | Count |
| --- | --- |
| Scenarios hand-written | 18 |
| Scenarios generated (sequences run, shrinking included) | 50 |
| Steps compared | 470 |
| Mismatches | 0 |

## What is compared

Tags, every attribute (`role`, `aria-*`, `data-*` and the rest), text, the value and checked state of form controls, which element has focus, every callback with its arguments in order, the return value of every command, and uncaught errors.

- `class`: not compared
- `style`: not compared
- Generated ids are numbered by first appearance when they match: `:r[0-9a-z]+:`, `«r[0-9a-z]+»`, `_r_[0-9a-z]+_`

### Not compared

| What | Reason | Set by |
| --- | --- | --- |
| elements matching `head, script, style, link, template, noscript` | not rendered content | the kit |
| attribute `value` on `input[type=text]` | React mirrors the value of a controlled input into the value attribute; Effect UI sets the property only. The value property is compared. | this repository |
| attribute `checked` on `input[type=checkbox]` | React writes a checked attribute on a checkbox that is mounted checked; Effect UI sets the property only. The checked property is compared. | this repository |

## Hand-written scenarios

| Scenario | Subject | Clock | Steps | Steps compared | Result |
| --- | --- | --- | --- | --- | --- |
| first paint of the default grid | `grid` | real | 0 | 0 | equal |
| a header sorts ascending, descending and back to unsorted | `grid` | real | 5 | 5 | equal |
| Shift and Enter on a second header adds it to the sorting | `grid` | real | 5 | 5 | equal |
| the global filter narrows the rows and puts the page back to the first | `grid` | real | 5 | 5 | equal |
| a column filter and the status buttons from the faceted values | `grid` | real | 5 | 5 | equal |
| pagination and page size | `grid` | real | 11 | 11 | equal |
| row selection, one row and the page | `grid` | real | 8 | 8 | equal |
| the keyboard checks a row | `grid` | real | 7 | 7 | equal |
| expansion of one row and of all rows | `grid` | real | 7 | 7 | equal |
| column visibility, order and pinning | `grid` | real | 8 | 8 | equal |
| column sizes by a button and by a drag on the resize handle | `grid` | real | 5 | 5 | equal |
| a pinned row stays on top through sorting and paging | `grid` | real | 5 | 5 | equal |
| a journey through every feature | `grid` | real | 14 | 14 | equal |
| ten columns and forty rows | `grid` | real | 6 | 6 | equal |
| first paint with the state in the owner | `controlled` | real | 0 | 0 | equal |
| a journey through every feature with the state in the owner | `controlled` | real | 14 | 14 | equal |
| the owner gets each change once: sorting, filter, selection, expansion, sizes | `controlled` | real | 10 | 10 | equal |
| the core puts the page back itself when a filter changes, and the owner hears it | `controlled` | real | 5 | 5 | equal |

## Generated scenarios

Sequences are drawn with fast-check from the steps the repository lists. A failing sequence is shrunk to the shortest one that still differs.

| Scenario | Subject | Clock | Seed | Sequences asked | Sequences run | Longest | Steps compared | Shrinks | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random steps on the grid | `grid` | real | 20261208 | 20 | 20 | 12 | 151 | 0 | equal |
| random steps with the state in the owner | `controlled` | real | 20261208 | 20 | 20 | 12 | 151 | 0 | equal |
| random steps on ten columns | `grid` | real | 20261208 | 10 | 10 | 10 | 48 | 0 | equal |
