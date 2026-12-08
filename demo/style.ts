const css = `
body { margin: 16px; font: 14px/1.4 system-ui, sans-serif; color: #1f2430; }
[data-toolbar], [data-pager] { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 0 0 12px; }
[data-pager] { margin: 12px 0; }
input[type=text] { padding: 4px 8px; border: 1px solid #b7bdc9; border-radius: 4px; font: inherit; }
button { padding: 4px 10px; border: 1px solid #b7bdc9; border-radius: 4px; background: #f5f6f8; font: inherit; }
button[aria-pressed=true] { background: #dbe7ff; border-color: #5b8def; }
button[aria-disabled=true] { color: #9aa1ad; }
table { border-collapse: collapse; }
th, td { border: 1px solid #d5d9e0; padding: 4px 8px; text-align: left; }
th { background: #eef0f4; }
th[aria-sort=ascending], th[aria-sort=descending] { background: #dbe7ff; }
th[data-pinned=start], td[data-cell=age] strong { color: #7a3e00; }
tr[data-selected=true] td { background: #fff6d6; }
tr[data-pinned=top] td { background: #e3f6e8; }
tr[data-depth="1"] td[data-cell] { padding-left: 28px; }
[data-status] { padding: 1px 8px; border-radius: 10px; background: #e6e8ee; }
[data-status=single] { background: #d9f2e1; }
[data-status=complicated] { background: #fbe0e0; }
[data-direction] { margin-left: 6px; font-size: 12px; color: #3a5fc4; }
[data-testid^=resize-] { margin-left: 6px; color: #9aa1ad; cursor: col-resize; }
output { display: block; max-width: 900px; font: 12px/1.4 ui-monospace, monospace; color: #555; overflow-wrap: anywhere; }
`

export const applyStyle = (): void => {
  const style = document.createElement("style")
  style.textContent = css
  document.head.append(style)
}

export const demoParams = { rows: 12, children: 2, pageSize: 5, wide: false }
