# Bench: the React original against the port

Written by `bun run bench`. Chromium 156.0.8078.4, headless, 10 runs for each side of each case, every run on a fresh page, the two sides taking turns. A time is the case's script plus a forced layout, in milliseconds. A long task is a main-thread task over 50 ms, counted with a PerformanceObserver.

## Where the port is slower or larger

- LARGER: the minimal consumer bundle of the port is 88.4 kB gzip against 84.0 kB for the original (1.05x).

## Bundle size of a minimal consumer

Each side is one entry file that imports the package and mounts it once, bundled and minified with everything it needs.

| Side | Files | Bytes | Gzip bytes |
| --- | --- | --- | --- |
| original | 1 | 284005 (284.0 kB) | 83969 (84.0 kB) |
| port | 1 | 277773 (277.8 kB) | 88392 (88.4 kB) |

## Cases

| Case | Original median | Original spread | Port median | Port spread | Port against original | Long tasks, original | Long tasks, port |
| --- | --- | --- | --- | --- | --- | --- | --- |
| first mount (1,000 rows of 10 columns, every row drawn, with the toolbar, the footer and the pager) | 97.9 | 97.2 to 102.1, middle half 97.6 to 98.3 | 92.1 | 91.7 to 92.6, middle half 91.8 to 92.5 | 0.94x | 10 in 10 of 10 runs, longest 102.0 ms | 10 in 10 of 10 runs, longest 92.0 ms |
| 200 sort toggles (the same table with every row drawn; one click on a header at a time, the header and the first row read after each) | 3023.0 | 3002.1 to 3152.8, middle half 3009.4 to 3079.6 | 1932.3 | 1830.6 to 2005.5, middle half 1879.0 to 1956.0 | 0.64x | 10 in 10 of 10 runs, longest 3152.0 ms | 10 in 10 of 10 runs, longest 2005.0 ms |
| 200 page changes (1,000 rows of 10 columns, 50 a page; one click on next (or first, at the end) at a time, the page label and the first row read after each) | 296.0 | 288.4 to 312.5, middle half 293.2 to 298.8 | 223.1 | 216.8 to 228.6, middle half 217.9 to 224.5 | 0.75x | 10 in 10 of 10 runs, longest 312.0 ms | 10 in 10 of 10 runs, longest 228.0 ms |
