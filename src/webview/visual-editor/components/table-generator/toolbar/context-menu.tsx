import { useEffect, useRef } from 'react'
import {
  BorderTheme,
  insertColumn,
  insertRow,
  mergeCells,
  moveCaption,
  removeCaption,
  removeColumnWidths,
  removeRowsOrColumns,
  removeTable,
  setAlignment,
  setBorders,
  setColumnWidth,
  unmergeCells,
} from '../table-commands'
import { formatColumnWidth, parseColumnWidth } from '../column-width'
import { TableSelection } from '../table-selection'
import { useTableContext } from '../contexts/table-context'
import { useTableSelection } from '../contexts/selection-context'
import type { TableData } from '../table-model'
import { useTableUI, type MenuRequest } from '../contexts/ui-context'
import { useTableEditing } from '../contexts/editing-context'

type MenuItem = {
  id: string
  /** Whether it only asks VS Code for a value. */
  asksForValue?: boolean
  run: (value: string) => void
}

// The table whose menu is open. Its element outlives the React components.
let menuTarget: HTMLElement | null = null

/** Tells VS Code which items to show in its context menu for a table. */
export function setMenuTarget(
  host: HTMLElement,
  selection: TableSelection,
  model: TableData,
  { caption }: { caption: boolean }
) {
  menuTarget = host
  const { minX, maxX } = selection.normalized()
  const columns = new TableSelection(
    { row: 0, cell: minX },
    { row: model.rows.length - 1, cell: maxX }
  ).explode(model)
  const merged = selection.isMergedCellSelected(model)
  host.dataset.vscodeContext = JSON.stringify({
    webviewSection: 'latexTable',
    latexTableMerged: merged,
    latexTableMergeable: !merged && selection.isMergeableCells(model),
    latexTableFixedWidth: columns.isOnlyFixedWidthColumns(model),
    latexTableCaption: caption,
  })
}

/** Runs the commands that are picked from the context menu. */
export function TableContextMenu() {
  const { selection } = useTableSelection()
  if (!selection) return null
  return <MenuCommands selection={selection} />
}

function MenuCommands({ selection }: { selection: TableSelection }) {
  const { view, parsed, positions, environment, directTableChild } =
    useTableContext()
  const { setSelection, dispatchCommand } = useTableSelection()
  const { request, clearRequest } = useTableUI()
  const { editing, hasDraft, requestAction } = useTableEditing()
  const { host } = useTableContext()
  const model = parsed.table

  // Commands for whole rows and columns apply to those of the selected cells.
  const { minX, maxX, minY, maxY } = selection.normalized()
  const rows = new TableSelection(
    { row: minY, cell: 0 },
    { row: maxY, cell: model.columns.length - 1 }
  )
  const columns = new TableSelection(
    { row: 0, cell: minX },
    { row: model.rows.length - 1, cell: maxX }
  ).explode(model)
  const merged = selection.isMergedCellSelected(model)
  const alignmentTarget = merged ? selection : columns
  const align = (value: 'left' | 'center' | 'right' | 'paragraph') => () =>
    setAlignment(view, alignmentTarget, value, positions, model)
  const borders = (theme: BorderTheme) => () =>
    setBorders(view, theme, positions, model)

  const items: MenuItem[] = [
    {
      id: 'insert-row-above',
      run: () => insertRow(view, selection, positions, false, model),
    },
    {
      id: 'insert-row-below',
      run: () => insertRow(view, selection, positions, true, model),
    },
    {
      id: 'insert-column-left',
      run: () => insertColumn(view, selection, positions, false, model),
    },
    {
      id: 'insert-column-right',
      run: () => insertColumn(view, selection, positions, true, model),
    },
    { id: 'align-left', run: align('left') },
    { id: 'align-center', run: align('center') },
    { id: 'align-right', run: align('right') },
    { id: 'align-justify', run: align('paragraph') },
    {
      id: 'unwrap-text',
      run: () => removeColumnWidths(view, columns, positions, model),
    },
    {
      id: 'wrap-text',
      asksForValue: true,
      run: () => {
        setSelection(columns)
        menuTarget = host
        const { size } = model.columns[maxX]
        window.dispatchEvent(
          new CustomEvent('column-width-request', {
            detail: size ? formatColumnWidth(size) : '',
          })
        )
      },
    },
    {
      id: 'set-width',
      run: value =>
        setColumnWidth(view, columns, parseColumnWidth(value), positions, model),
    },
    { id: 'borders-all', run: borders(BorderTheme.FULLY_BORDERED) },
    { id: 'borders-none', run: borders(BorderTheme.NO_BORDERS) },
    { id: 'borders-booktabs', run: borders(BorderTheme.BOOKTABS) },
    { id: 'caption-none', run: () => removeCaption(view, environment) },
    {
      id: 'caption-above',
      run: () => moveCaption(view, positions, 'above', environment),
    },
    {
      id: 'caption-below',
      run: () => moveCaption(view, positions, 'below', environment),
    },
    {
      id: 'merge-cells',
      run: () =>
        merged
          ? unmergeCells(view, selection, model)
          : mergeCells(view, selection, model),
    },
    {
      id: 'delete-row',
      run: () => removeRowsOrColumns(view, rows, positions, model),
    },
    {
      id: 'delete-column',
      run: () => removeRowsOrColumns(view, columns, positions, model),
    },
    {
      id: 'delete-table',
      run: () => removeTable(view, positions, environment),
    },
  ]

  const run = ({ command: id, value = '' }: MenuRequest) => {
    const item = items.find(item => item.id === id)
    clearRequest()
    if (!item || view.state.readOnly) return
    // The table is rebuilt once the cell's text is saved, so run it after that.
    if (editing && (hasDraft() || item.asksForValue)) {
      requestAction({ type: 'menu', command: id })
    } else if (item.asksForValue) item.run(value)
    else dispatchCommand(() => item.run(value))
  }

  const latest = useRef(run)
  latest.current = run

  useEffect(() => {
    const onCommand = (event: Event) => {
      if (menuTarget === host) latest.current((event as CustomEvent).detail)
    }
    window.addEventListener('table-menu-command', onCommand)
    return () => window.removeEventListener('table-menu-command', onCommand)
  }, [host])

  useEffect(() => {
    if (!request) return
    // Commands update the table, which React cannot do from within an effect.
    const timeout = window.setTimeout(() => latest.current(request))
    return () => window.clearTimeout(timeout)
  }, [request])

  return null
}
