import { useTableContext } from './contexts/table-context'
import { useTableSelection } from './contexts/selection-context'
import { useTableEditing } from './contexts/editing-context'

export function ColumnSelector({
  column,
  hovered,
}: {
  column: number
  hovered: boolean
}) {
  const { parsed } = useTableContext()
  const { selection, selectColumn } = useTableSelection()
  const { requestAction } = useTableEditing()
  const selected = selection?.isColumnSelected(column, parsed.table)
  return (
    <td
      className={[
        'table-generator-selector-cell column-selector',
        hovered && 'hovered',
        selected && 'fully-selected',
      ]
        .filter(Boolean)
        .join(' ')}
      data-column-selector={column}
      onMouseDown={event => {
        event.preventDefault()
        if (event.button === 0) selectColumn(column, event.shiftKey)
      }}
      onContextMenu={event => {
        event.preventDefault()
        if (!selected) selectColumn(column, false)
        requestAction({ type: 'menu', x: event.clientX, y: event.clientY })
      }}
    />
  )
}

export function RowSelector({ row }: { row: number }) {
  const { parsed } = useTableContext()
  const { selection, selectRow } = useTableSelection()
  const { requestAction } = useTableEditing()
  const selected = selection?.isRowSelected(row, parsed.table)
  return (
    <td
      className={[
        'table-generator-selector-cell row-selector',
        selected && 'fully-selected',
      ]
        .filter(Boolean)
        .join(' ')}
      data-row-selector={row}
      onMouseDown={event => {
        event.preventDefault()
        if (event.button === 0) selectRow(row, event.shiftKey)
      }}
      onContextMenu={event => {
        event.preventDefault()
        if (!selected) selectRow(row, false)
        requestAction({ type: 'menu', x: event.clientX, y: event.clientY })
      }}
    />
  )
}
