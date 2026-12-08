# Gap check: mutants against the laws

Written by `bun run gap` with @tanstack/oracles 0.0.1 (`oracle-gaps`), seed 1. A mutant is one small change to an owned source file; it is killed when a law rejects it and is a gap when no law does.

GATE 3: laws 9, models 9, mutants 182/223 = 81.6%; @tanstack/oracles 0.0.1; bun run gap

| Measure | Value |
| --- | --- |
| Source files mutated | `src/binding.ts`, `src/Subscribe.ts`, `src/FlexRender.ts`, `src/UseTable.ts` |
| Mutants | 223 |
| Killed by a law | 182 |
| Gaps | 41 |
| Score | 81.6% |
| Gaps: setup-error | 5 |
| Gaps: survived | 35 |
| Gaps: unreached | 1 |

## Baseline

| Oracle file | Passed | Failed | Skipped |
| --- | --- | --- | --- |
| `laws/binding.oracle.test.ts` | 27 | 0 | 0 |
| `laws/state.oracle.test.ts` | 46 | 0 | 0 |

## Gaps

| Mutant | Where | Class | Change | Detail |
| --- | --- | --- | --- | --- |
| `binding.ts:M3` | `src/binding.ts:20` in `anyOf` | setup-error | `Schema.declare((_input: unknown): _input is A => true)` to `undefined` (value-undefined) | Cannot read properties of undefined (reading 'ast') |
| `binding.ts:M4` | `src/binding.ts:20` in `anyOf` | unreached | `true` to `false` (bool-flip) |  |
| `Subscribe.ts:M3` | `src/Subscribe.ts:38` in `Selecting` | survived | `props: anyOf<{ readonly input: Input }>()` to `(nothing)` (field-drop) |  |
| `Subscribe.ts:M4` | `src/Subscribe.ts:38` in `Selecting` | survived | `anyOf<{ readonly input: Input }>()` to `undefined` (value-undefined) |  |
| `Subscribe.ts:M5` | `src/Subscribe.ts:39` in `Selecting` | survived | `model: Schema.Struct({ selection: anyOf<Selection>(), tick: Schema.Number })` to `(nothing)` (field-drop) |  |
| `Subscribe.ts:M6` | `src/Subscribe.ts:39` in `Selecting` | survived | `Schema.Struct({ selection: anyOf<Selection>(), tick: Schema.Number })` to `undefined` (value-undefined) |  |
| `Subscribe.ts:M7` | `src/Subscribe.ts:39` in `Selecting` | survived | `selection: anyOf<Selection>()` to `(nothing)` (field-drop) |  |
| `Subscribe.ts:M8` | `src/Subscribe.ts:39` in `Selecting` | setup-error | `anyOf<Selection>()` to `undefined` (value-undefined) | Cannot read properties of undefined (reading 'ast') |
| `Subscribe.ts:M9` | `src/Subscribe.ts:39` in `Selecting` | survived | `tick: Schema.Number` to `(nothing)` (field-drop) |  |
| `Subscribe.ts:M10` | `src/Subscribe.ts:40` in `Selecting` | survived | `message: Message` to `(nothing)` (field-drop) |  |
| `Subscribe.ts:M14` | `src/Subscribe.ts:43` in `init` | survived | `selected: undefined` to `(nothing)` (field-drop) |  |
| `Subscribe.ts:M15` | `src/Subscribe.ts:43` in `init` | survived | `rendered: false` to `(nothing)` (field-drop) |  |
| `Subscribe.ts:M16` | `src/Subscribe.ts:43` in `init` | survived | `false` to `true` (bool-flip) |  |
| `Subscribe.ts:M22` | `src/Subscribe.ts:46` in `tick` | survived | `+` to `-` (arithmetic-swap) |  |
| `FlexRender.ts:M20` | `src/FlexRender.ts:22` in `content` | survived | `null` to `undefined` (return-undefined) |  |
| `UseTable.ts:M2` | `src/UseTable.ts:79` in `Message` | survived | `Notified: {}` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M4` | `src/UseTable.ts:79` in `Message` | survived | `key: Schema.String` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M5` | `src/UseTable.ts:79` in `Message` | survived | `updater: anyOf<unknown>()` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M6` | `src/UseTable.ts:79` in `Message` | setup-error | `anyOf<unknown>()` to `undefined` (value-undefined) | Cannot read properties of undefined (reading 'ast') |
| `UseTable.ts:M9` | `src/UseTable.ts:81` in `Event` | survived | `key: Schema.String` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M10` | `src/UseTable.ts:81` in `Event` | survived | `updater: anyOf<unknown>()` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M11` | `src/UseTable.ts:81` in `Event` | setup-error | `anyOf<unknown>()` to `undefined` (value-undefined) | Cannot read properties of undefined (reading 'ast') |
| `UseTable.ts:M25` | `src/UseTable.ts:105` in `reporting` | survived | `identityOf(handle)` to `undefined` (value-undefined) |  |
| `UseTable.ts:M49` | `src/UseTable.ts:128` in `makeHandle` | survived | `selector` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M50` | `src/UseTable.ts:129` in `makeHandle` | survived | `selected: undefined` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M51` | `src/UseTable.ts:130` in `makeHandle` | survived | `rendered: false` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M52` | `src/UseTable.ts:130` in `makeHandle` | survived | `false` to `true` (bool-flip) |  |
| `UseTable.ts:M55` | `src/UseTable.ts:133` in `makeHandle` | survived | `send: undefined` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M56` | `src/UseTable.ts:134` in `makeHandle` | survived | `options: undefined` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M57` | `src/UseTable.ts:135` in `makeHandle` | survived | `parts: undefined` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M60` | `src/UseTable.ts:141` in `Binding` | survived | `props: anyOf<{ readonly input: Input }>()` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M61` | `src/UseTable.ts:141` in `Binding` | survived | `anyOf<{ readonly input: Input }>()` to `undefined` (value-undefined) |  |
| `UseTable.ts:M62` | `src/UseTable.ts:142` in `Binding` | survived | `model: Schema.Struct({ handle: anyOf<Handle>(), tick: Schema.Number })` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M63` | `src/UseTable.ts:142` in `Binding` | survived | `Schema.Struct({ handle: anyOf<Handle>(), tick: Schema.Number })` to `undefined` (value-undefined) |  |
| `UseTable.ts:M64` | `src/UseTable.ts:142` in `Binding` | survived | `handle: anyOf<Handle>()` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M65` | `src/UseTable.ts:142` in `Binding` | setup-error | `anyOf<Handle>()` to `undefined` (value-undefined) | Cannot read properties of undefined (reading 'ast') |
| `UseTable.ts:M66` | `src/UseTable.ts:142` in `Binding` | survived | `tick: Schema.Number` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M67` | `src/UseTable.ts:143` in `Binding` | survived | `message: Message` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M68` | `src/UseTable.ts:144` in `Binding` | survived | `events: Event` to `(nothing)` (field-drop) |  |
| `UseTable.ts:M77` | `src/UseTable.ts:148` in `tick` | survived | `+` to `-` (arithmetic-swap) |  |
| `UseTable.ts:M113` | `src/UseTable.ts:189` in `onEmit` | survived | `?.` to `.` (optional-chain) |  |
