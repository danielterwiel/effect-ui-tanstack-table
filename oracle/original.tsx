import { functionalUpdate, FlexRender, Subscribe, useTable } from "@tanstack/react-table"
import type { ReactTable, Updater } from "@tanstack/react-table"
import { useState } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"
import type { Subjects } from "./kit/types.ts"
import {
  ariaSort,
  callbackName,
  columnsOf,
  controlledKeys,
  features,
  initialControlled,
  makePeople,
  pageSizes,
  paramsOf,
  stateText,
  statusValues
} from "./shared.ts"
import type { Controlled, Features, Params, Person } from "./shared.ts"

const columns = (wide: boolean) =>
  columnsOf(
    {
      strong: (text) => <strong>{text}</strong>,
      badge: (status) => <span data-status={status}>{status}</span>
    },
    wide
  )

const narrow = columns(false)
const wide = columns(true)

const GridView = ({ table }: { readonly table: ReactTable<Features, Person> }) => {
  const name = table.getColumn("firstName")
  const status = table.getColumn("status")
  const { pageIndex, pageSize } = table.state.pagination
  return (
    <div data-grid="">
      <div data-toolbar="">
        <input
          data-testid="global"
          type="text"
          placeholder="Search"
          value={String(table.state.globalFilter ?? "")}
          onChange={(event) => table.setGlobalFilter(event.target.value)}
        />
        <input
          data-testid="filter-name"
          type="text"
          placeholder="Filter first name"
          value={String(name?.getFilterValue() ?? "")}
          onChange={(event) => name?.setFilterValue(event.target.value)}
        />
        <button data-testid="status-all" type="button" aria-pressed={status?.getFilterValue() === undefined} onClick={() => status?.setFilterValue(undefined)}>
          all
        </button>
        {statusValues(table).map((value) => (
          <button
            key={value}
            data-testid={`status-${value}`}
            type="button"
            aria-pressed={status?.getFilterValue() === value}
            onClick={() => status?.setFilterValue(value)}
          >
            {value}
          </button>
        ))}
        <button data-testid="clear-sorting" type="button" onClick={() => table.resetSorting(true)}>
          Clear sorting
        </button>
        {table.getAllLeafColumns().map((column) => (
          <button
            key={column.id}
            data-testid={`toggle-${column.id}`}
            type="button"
            aria-pressed={column.getIsVisible()}
            onClick={() => column.toggleVisibility()}
          >
            {column.id}
          </button>
        ))}
        <button
          data-testid="reverse"
          type="button"
          onClick={() =>
            table.state.columnOrder.length > 0
              ? table.resetColumnOrder(true)
              : table.setColumnOrder(table.getAllLeafColumns().map((column) => column.id).reverse())}
        >
          {table.state.columnOrder.length > 0 ? "Reset order" : "Reverse columns"}
        </button>
        <button
          data-testid="pin-age"
          type="button"
          onClick={() => table.getColumn("age")?.pin(table.getColumn("age")?.getIsPinned() === false ? "start" : false)}
        >
          {table.getColumn("age")?.getIsPinned() === false ? "Pin age" : "Unpin age"}
        </button>
        <button data-testid="expand-all" type="button" onClick={() => table.toggleAllRowsExpanded()}>
          {table.getIsAllRowsExpanded() ? "Collapse all" : "Expand all"}
        </button>
        <button
          data-testid="wider"
          type="button"
          onClick={() => table.setColumnSizing((old) => ({ ...old, firstName: (old["firstName"] ?? 160) + 20 }))}
        >
          Wider
        </button>
        <button data-testid="reset-size" type="button" onClick={() => table.resetColumnSizing(true)}>
          Reset sizes
        </button>
      </div>
      <table>
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              <th colSpan={3}>
                <input
                  data-testid="select-all"
                  type="checkbox"
                  aria-label="Select page"
                  checked={table.getIsAllPageRowsSelected()}
                  onChange={table.getToggleAllPageRowsSelectedHandler()}
                />
              </th>
              {group.headers.map((header) => (
                <th
                  key={header.id}
                  data-column={header.column.id}
                  data-size={header.getSize()}
                  data-pinned={String(header.column.getIsPinned())}
                  aria-sort={ariaSort(header.column.getIsSorted())}
                >
                  <button data-testid={`sort-${header.column.id}`} type="button" onClick={header.column.getToggleSortingHandler()}>
                    <FlexRender header={header} />
                  </button>
                  {header.column.getIsSorted() === false ? null : (
                    <span data-direction="">{header.column.getIsSorted() === "asc" ? "up" : "down"}</span>
                  )}
                  <span data-testid={`resize-${header.column.id}`} onMouseDown={header.getResizeHandler()}>
                    ||
                  </span>
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {[...table.getTopRows(), ...table.getCenterRows()].map((row) => (
            <tr
              key={row.id}
              data-row={row.id}
              data-depth={row.depth}
              data-selected={String(row.getIsSelected())}
              data-pinned={String(row.getIsPinned())}
            >
              <td>
                <input
                  data-testid={`select-${row.id}`}
                  type="checkbox"
                  aria-label={`Select ${row.id}`}
                  checked={row.getIsSelected()}
                  onChange={row.getToggleSelectedHandler()}
                />
              </td>
              <td>
                {row.getCanExpand() ? (
                  <button data-testid={`expand-${row.id}`} type="button" aria-expanded={row.getIsExpanded()} onClick={() => row.toggleExpanded()}>
                    {row.getIsExpanded() ? "close" : "open"}
                  </button>
                ) : null}
              </td>
              <td>
                <button data-testid={`pin-${row.id}`} type="button" onClick={() => row.pin(row.getIsPinned() === false ? "top" : false)}>
                  {row.getIsPinned() === false ? "pin" : "unpin"}
                </button>
              </td>
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id} data-cell={cell.column.id}>
                  <table.FlexRender cell={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          {table.getFooterGroups().map((group) => (
            <tr key={group.id}>
              <td colSpan={3} />
              {group.headers.map((footer) => (
                <td key={footer.id} data-footer={footer.column.id}>
                  <FlexRender footer={footer} />
                </td>
              ))}
            </tr>
          ))}
        </tfoot>
      </table>
      <div data-pager="">
        <button data-testid="first" type="button" aria-disabled={!table.getCanPreviousPage()} onClick={() => table.firstPage()}>
          first
        </button>
        <button data-testid="previous" type="button" aria-disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>
          previous
        </button>
        <button data-testid="next" type="button" aria-disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>
          next
        </button>
        <button data-testid="last" type="button" aria-disabled={!table.getCanNextPage()} onClick={() => table.lastPage()}>
          last
        </button>
        <span data-testid="page">{`Page ${pageIndex + 1} of ${table.getPageCount()}`}</span>
        <span data-testid="count">{`${table.getFilteredRowModel().rows.length} of ${table.getPreFilteredRowModel().rows.length} rows`}</span>
        {pageSizes.map((size) => (
          <button key={size} data-testid={`size-${size}`} type="button" aria-pressed={pageSize === size} onClick={() => table.setPageSize(size)}>
            {String(size)}
          </button>
        ))}
      </div>
      <output data-testid="state">{stateText(table.state)}</output>
    </div>
  )
}

const options = (params: Params, data: ReadonlyArray<Person>) => ({
  features,
  columns: params.wide ? wide : narrow,
  data,
  getRowId: (row: Person) => row.id,
  getSubRows: (row: Person) => row.subRows,
  columnResizeMode: "onChange" as const
})

export const Grid = ({ params }: { readonly params: Params }) => {
  const [data] = useState(() => makePeople(params.rows, params.children))
  const table = useTable({
    ...options(params, data),
    initialState: { pagination: { pageIndex: 0, pageSize: params.pageSize } }
  })
  return <GridView table={table} />
}

type Report = (name: string) => (...args: ReadonlyArray<unknown>) => void

const ControlledGrid = ({ params, report }: { readonly params: Params; readonly report: Report }) => {
  const [data] = useState(() => makePeople(params.rows, params.children))
  const [state, setState] = useState(() => initialControlled(params.pageSize))
  const handlers = Object.fromEntries(
    controlledKeys.map((key) => [
      callbackName(key),
      (updater: Updater<unknown>) => {
        report(callbackName(key))(functionalUpdate(updater, state[key]))
        setState((old) => ({ ...old, [key]: functionalUpdate(updater, old[key]) }) as Controlled)
      }
    ])
  )
  const table = useTable({ ...options(params, data), ...handlers, state })
  return (
    <div data-controlled="">
      <GridView table={table} />
      <output data-testid="atoms">
        {controlledKeys.map((key) => (
          <Subscribe key={key} source={table.baseAtoms[key]} selector={(value: unknown) => JSON.stringify(value)}>
            {(text) => <span data-atom={key}>{text}</span>}
          </Subscribe>
        ))}
      </output>
    </div>
  )
}

export const mountGrid = (root: HTMLElement, params: Params): { readonly unmount: () => void } => {
  const reactRoot = createRoot(root)
  flushSync(() => {
    reactRoot.render(<Grid params={params} />)
  })
  return { unmount: () => reactRoot.unmount() }
}

export const subjects: Subjects = {
  grid: ({ root, params }) => mountGrid(root, paramsOf(params)),
  controlled: ({ root, params, callback }) => {
    const reactRoot = createRoot(root)
    flushSync(() => {
      reactRoot.render(<ControlledGrid params={paramsOf(params)} report={callback} />)
    })
    return { unmount: () => reactRoot.unmount() }
  }
}
