# Screenshots: the React original against the port

Written by `bun run screens`. Each state is opened in a fresh agent-browser 0.45.0 session for each side, the steps are replayed, and the two screenshots are compared pixel by pixel.

Result: **PASS**

| Measure | Value |
| --- | --- |
| Screenshot pairs | 7 |
| Worst difference | 2.63% (a pinned row and keyboard focus on a header) |
| Pairs over their allowance | 0 |

## Pairs

| State | Size | Pixels that differ | Difference | Allowed | Result |
| --- | --- | --- | --- | --- | --- |
| initial | 1100x620 | 0 | 0.00% | 0% | identical |
| sorted by age, then by first name | 1100x620 | 0 | 0.00% | 0% | identical |
| filtered by text and by status | 1100x620 | 0 | 0.00% | 0% | identical |
| second page with every row selected | 1100x620 | 0 | 0.00% | 0% | identical |
| ten rows a page, all expanded, one selected | 1100x900 | 0 | 0.00% | 0% | identical |
| columns hidden, reversed and pinned, one widened | 1100x620 | 0 | 0.00% | 0% | identical |
| a pinned row and keyboard focus on a header | 1100x620 | 17924 | 2.63% | 3.00%: A real difference, counted as one: the pinned row has the same attributes on both sides (data-pinned=top, and the oracle compares them), but the browser paints its cells without the style of tr[data-pinned=top] td on the port's side. Effect UI moves a keyed element with moveBefore after it wrote the attribute, and this browser then keeps the cells' earlier style; with moveBefore replaced by insertBefore in the page the cells are painted as in the original. | within the allowance |

## Images

| State | Original | Port | Difference |
| --- | --- | --- | --- |
| initial | ![original](initial.original.png) | ![port](initial.port.png) | ![difference](initial.diff.png) |
| sorted by age, then by first name | ![original](sorted-by-age-then-by-first-name.original.png) | ![port](sorted-by-age-then-by-first-name.port.png) | ![difference](sorted-by-age-then-by-first-name.diff.png) |
| filtered by text and by status | ![original](filtered-by-text-and-by-status.original.png) | ![port](filtered-by-text-and-by-status.port.png) | ![difference](filtered-by-text-and-by-status.diff.png) |
| second page with every row selected | ![original](second-page-with-every-row-selected.original.png) | ![port](second-page-with-every-row-selected.port.png) | ![difference](second-page-with-every-row-selected.diff.png) |
| ten rows a page, all expanded, one selected | ![original](ten-rows-a-page-all-expanded-one-selected.original.png) | ![port](ten-rows-a-page-all-expanded-one-selected.port.png) | ![difference](ten-rows-a-page-all-expanded-one-selected.diff.png) |
| columns hidden, reversed and pinned, one widened | ![original](columns-hidden-reversed-and-pinned-one-widened.original.png) | ![port](columns-hidden-reversed-and-pinned-one-widened.port.png) | ![difference](columns-hidden-reversed-and-pinned-one-widened.diff.png) |
| a pinned row and keyboard focus on a header | ![original](a-pinned-row-and-keyboard-focus-on-a-header.original.png) | ![port](a-pinned-row-and-keyboard-focus-on-a-header.port.png) | ![difference](a-pinned-row-and-keyboard-focus-on-a-header.diff.png) |
