import type { OracleSuite, Step } from "./kit/types.ts"

const click = (id: string): Step => ({ type: "click", target: `[data-testid=${id}]` })

const type = (id: string, text: string): Step => ({ type: "type", target: `[data-testid=${id}]`, text })

const focus = (id: string): Step => ({ type: "focus", target: `[data-testid=${id}]` })

const key = (name: string): Step => ({ type: "key", key: name })

const wide = { rows: 40, children: 0, pageSize: 10, wide: true }

const journey: ReadonlyArray<Step> = [
  click("sort-age"),
  click("next"),
  type("global", "a"),
  click("select-all"),
  click("expand-all"),
  click("toggle-lastName"),
  click("reverse"),
  click("pin-age"),
  click("wider"),
  click("status-single"),
  click("size-10"),
  click("clear-sorting"),
  click("status-all"),
  key("Backspace")
]

const alphabet: ReadonlyArray<Step> = [
  click("sort-firstName"),
  click("sort-age"),
  click("sort-status"),
  click("clear-sorting"),
  click("next"),
  click("previous"),
  click("last"),
  click("first"),
  click("size-10"),
  click("size-5"),
  click("select-p0"),
  click("select-p4"),
  click("select-all"),
  click("expand-p0"),
  click("expand-p3"),
  click("expand-all"),
  click("pin-p1"),
  click("toggle-age"),
  click("toggle-lastName"),
  click("reverse"),
  click("pin-age"),
  click("wider"),
  click("reset-size"),
  click("status-single"),
  click("status-complicated"),
  click("status-all"),
  type("global", "a"),
  type("filter-name", "n"),
  key("Backspace"),
  key("Tab"),
  key("Space")
]

export const suite: OracleSuite = {
  scenarios: [
    { name: "first paint of the default grid", subject: "grid", steps: [] },
    {
      name: "a header sorts ascending, descending and back to unsorted",
      subject: "grid",
      steps: [click("sort-firstName"), click("sort-firstName"), click("sort-firstName"), click("sort-age"), click("clear-sorting")]
    },
    {
      name: "Shift and Enter on a second header adds it to the sorting",
      subject: "grid",
      steps: [click("sort-status"), focus("sort-age"), key("Shift+Enter"), key("Shift+Enter"), key("Enter")]
    },
    {
      name: "the global filter narrows the rows and puts the page back to the first",
      subject: "grid",
      steps: [click("next"), type("global", "a"), type("global", "d"), key("Backspace"), key("Backspace")]
    },
    {
      name: "a column filter and the status buttons from the faceted values",
      subject: "grid",
      steps: [type("filter-name", "a"), click("status-single"), click("status-relationship"), click("status-all"), key("Backspace")]
    },
    {
      name: "pagination and page size",
      subject: "grid",
      steps: [click("next"), click("next"), click("previous"), click("last"), click("next"), click("first"), click("previous"), click("size-10"), click("last"), click("size-20"), click("size-5")]
    },
    {
      name: "row selection, one row and the page",
      subject: "grid",
      steps: [click("select-p0"), click("select-p1"), click("select-p0"), click("select-all"), click("next"), click("select-all"), click("select-all"), click("previous")]
    },
    {
      name: "the keyboard checks a row",
      subject: "grid",
      steps: [focus("select-p2"), key("Space"), key("Tab"), key("Tab"), key("Enter"), key("Shift+Tab"), key("Space")]
    },
    {
      name: "expansion of one row and of all rows",
      subject: "grid",
      steps: [click("expand-p0"), click("expand-p3"), click("select-p0-1"), click("expand-p0"), click("expand-all"), click("next"), click("expand-all")]
    },
    {
      name: "column visibility, order and pinning",
      subject: "grid",
      steps: [click("toggle-age"), click("toggle-firstName"), click("toggle-age"), click("reverse"), click("pin-age"), click("reverse"), click("pin-age"), click("toggle-firstName")]
    },
    {
      name: "column sizes by a button and by a drag on the resize handle",
      subject: "grid",
      steps: [
        click("wider"),
        click("wider"),
        { type: "drag", target: "[data-testid=resize-age]", by: { x: 40, y: 0 }, moves: 4 },
        { type: "drag", target: "[data-testid=resize-lastName]", by: { x: -30, y: 0 }, moves: 3 },
        click("reset-size")
      ]
    },
    {
      name: "a pinned row stays on top through sorting and paging",
      subject: "grid",
      steps: [click("pin-p2"), click("sort-firstName"), click("next"), click("pin-p2"), click("pin-p7")]
    },
    { name: "a journey through every feature", subject: "grid", steps: journey },
    {
      name: "ten columns and forty rows",
      subject: "grid",
      params: wide,
      steps: [click("sort-score"), click("toggle-city"), click("last"), type("global", "red"), click("select-all"), click("reverse")]
    },
    { name: "first paint with the state in the owner", subject: "controlled", steps: [] },
    { name: "a journey through every feature with the state in the owner", subject: "controlled", steps: journey },
    {
      name: "the owner gets each change once: sorting, filter, selection, expansion, sizes",
      subject: "controlled",
      steps: [
        click("sort-firstName"),
        focus("sort-age"),
        key("Shift+Enter"),
        type("filter-name", "a"),
        click("select-all"),
        click("expand-p0"),
        click("next"),
        click("wider"),
        { type: "drag", target: "[data-testid=resize-age]", by: { x: 25, y: 0 }, moves: 5 },
        click("reset-size")
      ]
    },
    {
      name: "the core puts the page back itself when a filter changes, and the owner hears it",
      subject: "controlled",
      steps: [click("last"), type("global", "o"), click("status-complicated"), click("last"), click("status-all")]
    }
  ],
  generated: [
    { name: "random steps on the grid", subject: "grid", alphabet, sequences: 20, maxLength: 12 },
    { name: "random steps with the state in the owner", subject: "controlled", alphabet, sequences: 20, maxLength: 12 },
    { name: "random steps on ten columns", subject: "grid", params: wide, alphabet, sequences: 10, maxLength: 10 }
  ],
  ignore: [
    {
      kind: "attribute",
      name: "value",
      selector: "input[type=text]",
      reason:
        "React mirrors the value of a controlled input into the value attribute; Effect UI sets the property only. The value property is compared."
    },
    {
      kind: "attribute",
      name: "checked",
      selector: "input[type=checkbox]",
      reason:
        "React writes a checked attribute on a checkbox that is mounted checked; Effect UI sets the property only. The checked property is compared."
    }
  ]
}
