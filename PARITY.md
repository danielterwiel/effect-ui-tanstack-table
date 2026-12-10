# Parity with the original tests

Written by `bun run parity` from `upstream/` (originals) and `test/` (port). Do not edit by hand: reasons live in `parity.overrides.json` and `known-failing.json`.

Result: **PASS, with 1 original test(s) failing (1 entry in known-failing.json)**

## Totals

| Measure | Count |
| --- | --- |
| Original test files | 6 |
| Original tests | 36 |
| ported (nothing but imports changed) | 26 |
| adapted (reason recorded) | 0 |
| not-applicable (reason recorded) | 0 |
| not-exposed (API named) | 10 |
| missing | 0 |
| failing (listed in known-failing.json) | 1 |
| Entries in known-failing.json | 1 |
| Entries in known-failing.json that match no original test | 0 |
| Of the ported and adapted: skipped or todo in the original too | 0 |
| Fewer expect calls than the original, reason recorded | 0 |
| Tests only in the port | 48 |
| Original lines unchanged, files with a counterpart | 100.0% (1,834 of 1,834) |
| Problems | 0 |

## Files

| Original file | Tests | ported | adapted | not-applicable | not-exposed | missing | failing (listed) | Only in the port | Lines unchanged | Code outside the tests |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `upstream/tests/adapterReactivity.test.tsx` | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 100.0% (575 of 575) | same |
| `upstream/tests/createTableHook.test.tsx` | 5 | 0 | 0 | 0 | 5 | 0 | 0 | 0 | no counterpart | no counterpart |
| `upstream/tests/expandedAutoResetLoop.test.tsx` | 5 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 100.0% (212 of 212) | same |
| `upstream/tests/ssr.test.tsx` | 3 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 100.0% (163 of 163) | same |
| `upstream/tests/useLegacyTable.test.tsx` | 5 | 0 | 0 | 0 | 5 | 0 | 0 | 0 | no counterpart | no counterpart |
| `upstream/tests/useTable.test.tsx` | 12 | 12 | 0 | 0 | 0 | 0 | 1 | 0 | 100.0% (884 of 884) | same |

## failing (listed in known-failing.json)

These original tests fail in the port. They run on every `bun run test` and stay red; each entry is a debt, not a pass.

| Original file | Test | Class | Reason |
| --- | --- | --- | --- |
| `upstream/tests/useTable.test.tsx` | useTable state subscriptions › does not mutate base state or notify subscribers from a suspended render | no-equivalent-in-effect-ui | The test starts a React transition whose render suspends and is thrown away, and expects the table to be untouched. Effect UI has no render that is abandoned: every render is committed, so the binding publishes the options of that render to the table's atoms and the page shows them. |

## not-exposed

Tests of an API this adapter does not expose.

| Original file | Tests | API |
| --- | --- | --- |
| `upstream/tests/createTableHook.test.tsx` | all 5 | `createTableHook` |
| `upstream/tests/useLegacyTable.test.tsx` | all 5 | `useLegacyTable` |

## Support files

Original files without tests that have a counterpart in the port.

| Original file | Lines unchanged |
| --- | --- |
| `upstream/tests/test-setup.ts` | 100.0% (3 of 3) |

## Test files only in the port

| File | Tests |
| --- | --- |
| `test/native/consumer-store.test.ts` | 2 |
| `test/native/failure.test.ts` | 2 |
| `test/native/handlers.test.ts` | 3 |
| `test/native/production.smoke.test.ts` | 1 |
| `test/native/readme.test.ts` | 1 |
| `test/native/table.test.ts` | 9 |
| `test/native/two-tables.test.ts` | 2 |
| `test/native/types.test.ts` | 1 |
| `test/native/view-inference.test-d.ts` | 27 |
