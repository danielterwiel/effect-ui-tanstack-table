# Bench: the React original against the port

Written by `bun run bench`. Chromium 156.0.8078.4, headless, 10 runs for each side of each case, every run on a fresh page, the two sides taking turns. A time is the case's script plus a forced layout, in milliseconds. A long task is a main-thread task over 50 ms, counted with a PerformanceObserver.

## Where the port is slower or larger

- LARGER: the minimal consumer bundle of the port is 88.5 kB gzip against 84.0 kB for the original (1.05x).

## Bundle size of a minimal consumer

Each side is one entry file that imports the package and mounts it once, bundled and minified with everything it needs.

| Side | Files | Bytes | Gzip bytes |
| --- | --- | --- | --- |
| original | 1 | 284005 (284.0 kB) | 83969 (84.0 kB) |
| port | 1 | 277970 (278.0 kB) | 88451 (88.5 kB) |

## Cases

| Case | Original median | Original spread | Port median | Port spread | Port against original | Long tasks, original | Long tasks, port |
| --- | --- | --- | --- | --- | --- | --- | --- |
| first mount (1,000 rows of 10 columns, every row drawn, with the toolbar, the footer and the pager) | 98.8 | 97.6 to 104.7, middle half 98.2 to 99.5 | 93.0 | 92.0 to 100.4, middle half 92.3 to 94.6 | 0.94x | 10 in 10 of 10 runs, longest 104.0 ms | 10 in 10 of 10 runs, longest 100.0 ms |
| 200 sort toggles (the same table with every row drawn; one click on a header at a time, the header and the first row read after each) | 3169.2 | 3087.4 to 3346.2, middle half 3150.9 to 3199.0 | 1955.9 | 1872.2 to 2068.2, middle half 1901.5 to 2019.2 | 0.62x | 10 in 10 of 10 runs, longest 3346.0 ms | 10 in 10 of 10 runs, longest 2068.0 ms |
| 200 page changes (1,000 rows of 10 columns, 50 a page; one click on next (or first, at the end) at a time, the page label and the first row read after each) | 308.9 | 299.8 to 326.4, middle half 303.3 to 312.2 | 236.9 | 231.3 to 241.8, middle half 234.3 to 238.7 | 0.77x | 10 in 10 of 10 runs, longest 326.0 ms | 10 in 10 of 10 runs, longest 242.0 ms |
