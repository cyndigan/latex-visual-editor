import { useTableContext } from './contexts/table-context'
import { useTableEditing } from './contexts/editing-context'

/** Buttons at the edges of the table that add a row or column. */
export function AddButtons() {
  const { view, parsed } = useTableContext()
  const { requestAction } = useTableEditing()
  if (view.state.readOnly) return null
  const { rows, columns } = parsed.table
  const button = (
    className: string,
    label: string,
    row: number,
    column: number
  ) => (
    <button
      type="button"
      tabIndex={-1}
      className={`table-generator-add-button ${className}`}
      title={label}
      aria-label={label}
      onMouseDown={event => event.preventDefault()}
      onClick={() => requestAction({ type: 'edit', row, column })}
    >
      <span className="codicon codicon-add" aria-hidden />
    </button>
  )
  return (
    <>
      {button('add-row', 'Add row', rows.length, 0)}
      {button('add-column', 'Add column', 0, columns.length)}
    </>
  )
}
