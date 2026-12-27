import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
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
  unmergeCells,
} from '../table-commands'
import { TableSelection } from '../table-selection'
import { useTableContext } from '../contexts/table-context'
import { useTableSelection } from '../contexts/selection-context'
import { useTableUI, type MenuPosition } from '../contexts/ui-context'

type MenuItem = {
  id: string
  label: string
  icon?: string
  active?: boolean
  disabled?: boolean
  /** Whether it only opens a dialog. */
  opensDialog?: boolean
  run: () => void
}

type Submenu = {
  id: string
  label: string
  disabled?: boolean
  items: MenuItem[]
}

type MenuEntry = MenuItem | Submenu | 'divider'

const SUBMENU_WIDTH = 220
const SUBMENU_HEIGHT = 180

const count = (amount: number, noun: string) =>
  amount === 1 ? noun : `${amount} ${noun}s`

export function TableContextMenu() {
  const { contextMenu } = useTableUI()
  const { selection } = useTableSelection()
  const { view } = useTableContext()
  if (!contextMenu || !selection || view.state.readOnly) return null
  return <OpenContextMenu position={contextMenu} selection={selection} />
}

function OpenContextMenu({
  position,
  selection,
}: {
  position: MenuPosition
  selection: TableSelection
}) {
  const { view, parsed, positions, environment, directTableChild } =
    useTableContext()
  const { setSelection, dispatchCommand } = useTableSelection()
  const { setDialog, closeMenu } = useTableUI()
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
  const rowCount = selection.height()
  const columnCount = selection.maximumCellWidth(model)

  const merged = selection.isMergedCellSelected(model)
  const alignmentTarget = merged ? selection : columns
  const alignment = merged
    ? model.getCell(selection.from.row, selection.from.cell).multiColumn
        ?.columns.specification[0]?.alignment
    : model.columns[minX]?.alignment
  const alignmentItem = (
    value: 'left' | 'center' | 'right' | 'paragraph',
    label: string
  ): MenuItem => ({
    id: `table-generator-align-${label.toLowerCase()}`,
    label,
    icon: `format_align_${label.toLowerCase()}`,
    active: alignment === value,
    run: () => setAlignment(view, alignmentTarget, value, positions, model),
  })

  const borderTheme = model.getBorderTheme()
  const borderItem = (
    theme: BorderTheme,
    id: string,
    label: string,
    icon: string
  ): MenuItem => ({
    id: `table-generator-borders-${id}`,
    label,
    icon,
    active: borderTheme === theme,
    run: () => setBorders(view, theme, positions, model),
  })

  const caption = environment?.caption
  const captionAbove =
    caption !== undefined && caption.from < positions.tabular.from
  const captionBelow =
    caption !== undefined && caption.from > positions.tabular.to
  const fixedWidth = columns.isOnlyFixedWidthColumns(model)

  const entries: MenuEntry[] = [
    {
      id: 'table-generator-insert-row-above',
      label: `Insert ${count(rowCount, 'row')} above`,
      run: () => insertRow(view, selection, positions, false, model),
    },
    {
      id: 'table-generator-insert-row-below',
      label: `Insert ${count(rowCount, 'row')} below`,
      run: () => insertRow(view, selection, positions, true, model),
    },
    {
      id: 'table-generator-insert-column-left',
      label: `Insert ${count(columnCount, 'column')} left`,
      run: () => insertColumn(view, selection, positions, false, model),
    },
    {
      id: 'table-generator-insert-column-right',
      label: `Insert ${count(columnCount, 'column')} right`,
      run: () => insertColumn(view, selection, positions, true, model),
    },
    'divider',
    {
      id: 'table-generator-align-dropdown',
      label: merged ? 'Align cell' : 'Align column',
      items: [
        alignmentItem('left', 'Left'),
        alignmentItem('center', 'Center'),
        alignmentItem('right', 'Right'),
        ...(fixedWidth && !merged
          ? [alignmentItem('paragraph', 'Justify')]
          : []),
      ],
    },
    {
      id: 'format_text_wrap',
      label: 'Column width',
      items: [
        {
          id: 'table-generator-unwrap-text',
          label: 'Stretch width to text',
          active: columns.isOnlyNonFixedWidthColumns(model),
          run: () => removeColumnWidths(view, columns, positions, model),
        },
        {
          id: 'table-generator-wrap-text',
          label: fixedWidth ? 'Set fixed width…' : 'Fixed width (wrap text)…',
          active: fixedWidth,
          opensDialog: true,
          run: () => {
            setSelection(columns)
            setDialog('width')
          },
        },
      ],
    },
    {
      id: 'table-generator-borders-dropdown',
      label: 'Borders',
      items: [
        borderItem(
          BorderTheme.FULLY_BORDERED,
          'fully-bordered',
          'All borders',
          'border_all'
        ),
        borderItem(
          BorderTheme.NO_BORDERS,
          'no-borders',
          'No borders',
          'border_clear'
        ),
        borderItem(BorderTheme.BOOKTABS, 'booktabs', 'Booktabs', 'border_top'),
      ],
    },
    {
      id: 'table-generator-caption-dropdown',
      label: 'Caption',
      disabled: !environment || !directTableChild,
      items: [
        {
          id: 'table-generator-caption-none',
          label: 'No caption',
          active: !caption,
          run: () => removeCaption(view, environment),
        },
        {
          id: 'table-generator-caption-above',
          label: 'Caption above',
          active: captionAbove,
          run: () => moveCaption(view, positions, 'above', environment),
        },
        {
          id: 'table-generator-caption-below',
          label: 'Caption below',
          active: captionBelow,
          run: () => moveCaption(view, positions, 'below', environment),
        },
      ],
    },
    {
      id: 'table-generator-merge-cells',
      label: merged ? 'Unmerge cells' : 'Merge cells',
      disabled: !merged && !selection.isMergeableCells(model),
      run: () =>
        merged
          ? unmergeCells(view, selection, model)
          : mergeCells(view, selection, model),
    },
    'divider',
    {
      id: 'table-generator-remove-row',
      label: `Delete ${count(rowCount, 'row')}`,
      run: () => removeRowsOrColumns(view, rows, positions, model),
    },
    {
      id: 'table-generator-remove-column',
      label: `Delete ${count(columns.width(), 'column')}`,
      run: () => removeRowsOrColumns(view, columns, positions, model),
    },
    {
      id: 'table-generator-remove-table',
      label: 'Delete table',
      run: () => removeTable(view, positions, environment),
    },
  ]

  const run = (item: MenuItem) => {
    if (item.disabled) return
    closeMenu()
    if (item.opensDialog) item.run()
    else dispatchCommand(item.run)
  }

  return (
    <MenuPopup position={position}>
      {entries.map((entry, index) =>
        entry === 'divider' ? (
          <hr key={index} />
        ) : 'items' in entry ? (
          <SubmenuEntry key={entry.id} submenu={entry} run={run} />
        ) : (
          <MenuButton key={entry.id} item={entry} run={run} closesSubmenu />
        )
      )}
    </MenuPopup>
  )
}

/** Keeps the menu within the window and closes it on Escape or scroll. */
function MenuPopup({
  position,
  children,
}: {
  position: MenuPosition
  children: ReactNode
}) {
  const { closeMenu } = useTableUI()
  const ref = useRef<HTMLDivElement>(null)
  const [placement, setPlacement] = useState({ left: 0, top: 0, classes: '' })

  useLayoutEffect(() => {
    if (!ref.current) return
    const { width, height } = ref.current.getBoundingClientRect()
    const left = Math.max(0, Math.min(position.x, window.innerWidth - width))
    const top = Math.max(0, Math.min(position.y, window.innerHeight - height))
    const opensLeft = left + width + SUBMENU_WIDTH > window.innerWidth
    const opensUp = top + height + SUBMENU_HEIGHT / 2 > window.innerHeight
    setPlacement({
      left,
      top,
      classes: `${opensLeft ? ' opens-left' : ''}${opensUp ? ' opens-up' : ''}`,
    })
  }, [position])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
      }
      closeMenu()
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('scroll', closeMenu, true)
    window.addEventListener('blur', closeMenu)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('scroll', closeMenu, true)
      window.removeEventListener('blur', closeMenu)
    }
  }, [closeMenu])

  return (
    <div
      ref={ref}
      role="menu"
      className={`table-generator-context-menu table-generator-toolbar-dropdown-popover table-generator-toolbar-dropdown-menu${placement.classes}`}
      style={{ left: placement.left, top: placement.top }}
      onContextMenu={event => event.preventDefault()}
    >
      {children}
    </div>
  )
}

function SubmenuEntry({
  submenu,
  run,
}: {
  submenu: Submenu
  run(item: MenuItem): void
}) {
  const { openMenu, openSubmenu } = useTableUI()
  const open = openMenu === submenu.id && !submenu.disabled
  return (
    <span
      className="table-generator-submenu"
      onMouseEnter={() => openSubmenu(submenu.id)}
    >
      <button
        type="button"
        id={submenu.id}
        role="menuitem"
        disabled={submenu.disabled}
        aria-disabled={submenu.disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        className={open ? 'active' : ''}
        onMouseDown={event => event.preventDefault()}
        onClick={event => {
          event.stopPropagation()
          openSubmenu(submenu.id)
        }}
      >
        <span className="table-generator-button-label">{submenu.label}</span>
        <span aria-hidden="true">›</span>
      </button>
      {open && (
        <div
          role="menu"
          className="table-generator-toolbar-dropdown-popover table-generator-toolbar-dropdown-menu"
        >
          {submenu.items.map(item => (
            <MenuButton key={item.id} item={item} run={run} />
          ))}
        </div>
      )}
    </span>
  )
}

function MenuButton({
  item,
  run,
  closesSubmenu = false,
}: {
  item: MenuItem
  run(item: MenuItem): void
  closesSubmenu?: boolean
}) {
  const { openSubmenu } = useTableUI()
  return (
    <button
      type="button"
      id={item.id}
      role="menuitem"
      disabled={item.disabled}
      aria-disabled={item.disabled}
      className={item.active ? 'ol-cm-toolbar-dropdown-option-active' : ''}
      onMouseEnter={closesSubmenu ? () => openSubmenu(null) : undefined}
      onMouseDown={event => event.preventDefault()}
      onClick={event => {
        event.stopPropagation()
        run(item)
      }}
    >
      {item.icon && (
        <span className="material-symbols" aria-hidden="true">
          {item.icon}
        </span>
      )}
      <span className="table-generator-button-label">{item.label}</span>
    </button>
  )
}
