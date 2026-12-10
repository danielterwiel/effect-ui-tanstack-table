# Bench: the React original against the port

Written by `bun run bench`. Chromium 156.0.8078.4, headless, 10 runs for each side of each case, every run on a fresh page, the two sides taking turns. A time is the case's script plus a forced layout, in milliseconds. A long task is a main-thread task over 50 ms, counted with a PerformanceObserver.

## Where the port is slower or larger

- LARGER: the minimal consumer bundle of the port is 88.5 kB gzip against 84.0 kB for the original (1.05x).

## Bundle size of a minimal consumer

Each side is one entry file that imports the package and mounts it once, bundled and minified with everything it needs.

| Side | Files | Bytes | Gzip bytes |
| --- | --- | --- | --- |
| original | 1 | 284005 (284.0 kB) | 83969 (84.0 kB) |
| port | 1 | 278486 (278.5 kB) | 88527 (88.5 kB) |

## Cases

| Case | Original median | Original spread | Port median | Port spread | Port against original | Long tasks, original | Long tasks, port |
| --- | --- | --- | --- | --- | --- | --- | --- |
| first mount (1,000 rows of 10 columns, every row drawn, with the toolbar, the footer and the pager) | 114.6 | 105.4 to 128.6, middle half 113.3 to 117.4 | 105.8 | 97.6 to 115.3, middle half 100.6 to 109.6 | 0.92x | 10 in 10 of 10 runs, longest 128.0 ms | 10 in 10 of 10 runs, longest 115.0 ms |
| 200 sort toggles (the same table with every row drawn; one click on a header at a time, the header and the first row read after each) | 4080.7 | 3857.0 to 4540.1, middle half 4004.4 to 4296.3 | 2450.0 | 2083.9 to 2581.9, middle half 2370.4 to 2544.9 | 0.60x | 10 in 10 of 10 runs, longest 4540.0 ms | 10 in 10 of 10 runs, longest 2583.0 ms |
| 200 page changes (1,000 rows of 10 columns, 50 a page; one click on next (or first, at the end) at a time, the page label and the first row read after each) | 316.0 | 302.4 to 336.4, middle half 311.6 to 321.1 | 243.4 | 233.6 to 256.1, middle half 242.0 to 250.3 | 0.77x | 10 in 10 of 10 runs, longest 336.0 ms | 10 in 10 of 10 runs, longest 256.0 ms |
