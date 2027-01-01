import { reportCursor } from '../../../utils/cursor-location'
import {
  tableInUse,
  tableInUseEffect,
} from '../../../extensions/visual/selection'
import { mapOffset } from '../../../utils/map-offset'
import { isolateHistory } from '@codemirror/commands'
import { EditorSelection, type SelectionRange } from '@codemirror/state'
import { toggleRanges } from '../../../commands/ranges'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
  type RefObject,
} from 'react'
import { TableSelection } from '../table-selection'
import { typesetSourcePosition } from '../../../extensions/visual/utils/source-position'
import { unwrapSingleTabular } from '../rich-content'
import { fromCellText, toCellText } from '../cell-lines'
import { documentHistory, type HistoryStep } from '../document-history'
import {
  deleteTableSelectionChanges,
  pasteTableChanges,
  selectedTableText,
} from '../selection-operations'
import { insertColumn, insertRow } from '../table-commands'
import { useTableContext } from './table-context'
import { useTableUI } from './ui-context'
import {
  EditingContext,
  type CaretPosition,
  type CellDirection,
  type EditingCell,
  type EditingContextValue,
  type TableAction,
} from './editing-context'
import {
  SelectionContext,
  type SelectionContextValue,
} from './selection-context'
import { moveBeyondBlock } from '../../../extensions/visual/vertical-motion'

/** The part of a cell's source that is edited, without a tabular around it. */
function cellSource(source: string) {
  const content = unwrapSingleTabular(source)?.content ?? source
  return { content, start: Math.max(0, source.indexOf(content)) }
}

type PointerStart = {
  wrapper: HTMLElement | null
  x: number
  y: number
  row: number
  fromColumn: number
  toColumn: number
  /** Whether it started in the cell being edited, where dragging selects text. */
  inEditor: boolean
}

type TableFormattingState = {
  bold: boolean
  italic: boolean
}

let activeTable: HTMLElement | null = null
// Kept outside the component: pressing another cell commits the current edit,
// which remounts the table before the mouse button is released.
let pointerStart: PointerStart | null = null
const persistedSelections = new WeakMap<HTMLElement, TableSelection>()
const persistedSelectionsByPosition = new Map<number, TableSelection>()
const DRAG_THRESHOLD = 4
const ACTION_EVENT = 'table-action'
const ACTION_RETRY_DELAY = 20
const MAX_ACTION_ATTEMPTS = 100

export function TableInteractionProvider({
  wrapperRef,
  children,
}: PropsWithChildren<{ wrapperRef: RefObject<HTMLDivElement | null> }>) {
  const { view, parsed, positions, environment, content } = useTableContext()
  const { requestCommand } = useTableUI()
  const model = parsed.table
  const selectionKey = positions.tabular.from
  const [selectionState, setSelectionState] = useState<TableSelection | null>(
    () => {
      const wrapper = wrapperRef.current
      const persisted =
        persistedSelectionsByPosition.get(selectionKey) ??
        (wrapper ? persistedSelections.get(wrapper) : undefined)
      // Undo can remove the rows or columns that were selected.
      const fits =
        persisted &&
        [persisted.from, persisted.to].every(
          ({ row, cell }) =>
            row < model.rows.length && cell < model.columns.length
        )
      return fits ? persisted.explode(model) : null
    }
  )
  const [editing, setEditing] = useState<EditingCell | null>(null)
  const editingRef = useRef<EditingCell | null>(null)
  const [dragging, setDragging] = useState(false)
  const draggingRef = useRef(false)
  const exitOnMouseUp = useRef(false)

  const selectedText = useCallback(
    (selection: TableSelection) => selectedTableText(selection, model),
    [model]
  )

  const selectedFormatting = useCallback(
    (selection: TableSelection): TableFormattingState => {
      const { minX, maxX, minY, maxY } = selection.normalized()
      const isFormatted = (command: '\\textbf' | '\\textit') => {
        let hasCells = false
        let formatted = true
        model.iterateCells(minY, maxY, minX, maxX, cell => {
          hasCells = true
          const content = cell.content.trim()
          if (!content.startsWith(`${command}{`) || !content.endsWith('}')) {
            formatted = false
          }
        })
        return hasCells && formatted
      }
      return { bold: isFormatted('\\textbf'), italic: isFormatted('\\textit') }
    },
    [model]
  )

  // Hides the source that shows around the caret while the table is used.
  const hideSource = useCallback(() => {
    if (view.state.field(tableInUse, false) === false) {
      view.dispatch({ effects: tableInUseEffect.of() })
    }
  }, [view])

  const setSelection = useCallback(
    (next: TableSelection | null) => {
      const exploded = next?.explode(model) ?? null
      setSelectionState(exploded)
      const wrapper = wrapperRef.current
      if (exploded) {
        persistedSelectionsByPosition.set(selectionKey, exploded)
        if (wrapper) persistedSelections.set(wrapper, exploded)
      } else {
        persistedSelectionsByPosition.delete(selectionKey)
        if (wrapper) persistedSelections.delete(wrapper)
      }
      // Every table clears itself on a click outside it, which must not take
      // the keyboard from the table that was clicked.
      if (!exploded && activeTable !== wrapper) return
      activeTable = exploded ? wrapper : null
      // Not while the pointer is down, as the table would move under it.
      if (exploded && !pointerStart) hideSource()
      window.dispatchEvent(
        new CustomEvent('table-selection-changed', {
          detail: exploded
            ? { text: selectedText(exploded), formatting: selectedFormatting(exploded) }
            : { text: undefined },
        })
      )
    },
    [hideSource, model, selectedFormatting, selectedText, selectionKey,
      wrapperRef]
  )

  const keepExpanded = useCallback(() => {
    // The table stays rendered around a caret that was left behind.
    if (view.state.field(tableInUse, false)) return
    const range = environment?.table ?? positions.tabular
    const current = view.state.selection.main
    if (current.to < range.from || current.from > range.to) return
    const position =
      range.from > 0
        ? range.from - 1
        : Math.min(view.state.doc.length, range.to + 1)
    view.dispatch({ selection: EditorSelection.cursor(position) })
  }, [environment, positions.tabular, view])

  // Show which cell the keyboard and toolbar act on once its caret is gone.
  const highlightEditedCell = useCallback(() => {
    if (selectionState?.caret) {
      setSelection(new TableSelection(selectionState.from, selectionState.to))
    }
  }, [selectionState, setSelection])

  const commitEditing = useCallback((highlight = true) => {
    const current = editingRef.current
    if (!current) return
    editingRef.current = null
    setEditing(null)
    // Avoid a flash when the pointer is already moving the caret elsewhere.
    if (highlight && !pointerStart && !exitOnMouseUp.current) {
      highlightEditedCell()
    }
    if (view.state.readOnly || current.content === current.original) return
    const content = current.lineStyle
      ? fromCellText(current.content, current.lineStyle)
      : current.content
    if (content === current.initial) return
    const position = parsed.cellPositions[current.row]?.[current.cellIndex]
    if (!position) return
    keepExpanded()
    view.dispatch({
      changes: { ...position, insert: content },
      userEvent: 'input',
    })
  }, [highlightEditedCell, keepExpanded, parsed.cellPositions, view])

  const cancelEditing = useCallback(() => {
    editingRef.current = null
    setEditing(null)
    highlightEditedCell()
  }, [highlightEditedCell])
  const blurEditing = useCallback(
    (next: EventTarget | null) => {
      // Escape and Tab end the edit before the editor loses focus.
      if (!editingRef.current) return
      // Cells are only highlighted when the user selects them.
      if (!wrapperRef.current?.contains(next as Node | null)) setSelection(null)
      commitEditing(false)
    },
    [commitEditing, setSelection, wrapperRef]
  )
  const startEditing = useCallback(
    (
      row: number,
      cellIndex: number,
      source: string,
      initial: string = source,
      caret?: CaretPosition
    ) => {
      if (view.state.readOnly) return
      if (editingRef.current) commitEditing()
      const wrapper = unwrapSingleTabular(source)
      const column = model.rows[row].cells
        .slice(0, cellIndex)
        .reduce((sum, cell) => sum + (cell.multiColumn?.columnSpan ?? 1), 0)
      // A nested tabular with several columns is edited as it is written.
      const isTable = Boolean(wrapper && /(^|[^\\])&/.test(wrapper.content))
      const cellText = toCellText(wrapper?.content ?? source)
      const text = isTable ? wrapper!.content : cellText.text
      const specification =
        model.rows[row].cells[cellIndex].multiColumn?.columns.specification[0] ??
        model.columns[column]
      const next: EditingCell = {
        row,
        cellIndex,
        content: initial === source ? text : initial,
        original: text,
        initial: source,
        lineStyle:
          isTable
            ? undefined
            : {
                paragraph:
                  specification.isParagraphColumn ||
                  specification.content.includes('X'),
                alignment: specification.alignment,
                wrapper: wrapper
                  ? { prefix: wrapper.prefix, suffix: wrapper.suffix }
                  : undefined,
              },
        caret:
          typeof caret !== 'number'
            ? caret
            : isTable
              ? Math.max(0, caret - wrapper!.prefix.length)
              : cellText.offset(caret - (wrapper?.prefix.length ?? 0)),
      }
      // Content that stays a table keeps its surroundings.
      if (isTable) {
        next.lineStyle = undefined
        next.original = `${wrapper!.prefix}${text}${wrapper!.suffix}`
      }
      const bounds = model.getCellBoundaries(row, column)
      setSelection(
        new TableSelection(
          { row, cell: bounds.from },
          { row, cell: bounds.to },
          true
        )
      )
      editingRef.current = next
      setEditing(next)
    },
    [commitEditing, model, setSelection, view.state.readOnly]
  )
  const updateDraft = useCallback(
    (content: string) => {
      const current = editingRef.current
      if (!current) return
      const next = { ...current, content }
      editingRef.current = next
      setEditing(next)
    },
    []
  )

  // Committing an edit replaces this component once the document is parsed, so
  // follow-up actions go through the element, which outlives it.
  const requestAction = useCallback(
    (action: TableAction) => {
      const before = view.state.doc
      commitEditing(false)
      wrapperRef.current?.dispatchEvent(
        new CustomEvent(ACTION_EVENT, {
          detail: { action, changed: view.state.doc !== before, attempt: 0 },
        })
      )
    },
    [commitEditing, view, wrapperRef]
  )

  const hasDraft = useCallback(() => {
    const current = editingRef.current
    return Boolean(current && current.content !== current.original)
  }, [])

  const reportCaret = useCallback(
    (draft: string, head: number) => {
      const current = editingRef.current
      if (!current) return
      const position = parsed.cellPositions[current.row]?.[current.cellIndex]
      if (!position) return
      let written = current.lineStyle
        ? fromCellText(draft, current.lineStyle)
        : draft
      let from = position.from
      // Saving replaces the cell's source, including the space around it.
      if (draft === current.original || written === current.initial) {
        const raw = view.state.sliceDoc(position.from, position.to)
        written = current.initial
        from += Math.max(0, raw.indexOf(written))
      }
      const { content, start } = cellSource(written)
      reportCursor(from + start + mapOffset(draft, content, head))
    },
    [parsed.cellPositions, view]
  )

  // Puts the caret in the cell that holds a position of the source.
  useEffect(() => {
    const onRestore = (event: Event) => {
      const target = (event as CustomEvent<number>).detail
      parsed.cellPositions.forEach((cells, row) => {
        let column = 0
        cells.forEach((position, cellIndex) => {
          const first = column
          column +=
            model.rows[row].cells[cellIndex].multiColumn?.columnSpan ?? 1
          if (target < position.from || target > position.to) return
          const raw = view.state.sliceDoc(position.from, position.to)
          const source = model.rows[row].cells[cellIndex].content.trim()
          // A position in the source, which startEditing converts.
          const caret = Math.max(
            0,
            target - position.from - Math.max(0, raw.indexOf(source))
          )
          setSelection(new TableSelection({ row, cell: first }))
          startEditing(row, cellIndex, source, source, caret)
        })
      })
    }
    const onCommit = () => commitEditing(false)
    window.addEventListener('restore-cursor', onRestore)
    window.addEventListener('commit-cell-edit', onCommit)
    return () => {
      window.removeEventListener('restore-cursor', onRestore)
      window.removeEventListener('commit-cell-edit', onCommit)
    }
  }, [commitEditing, model, parsed.cellPositions, setSelection, startEditing,
      view])

  const stepHistory = useCallback(
    (step: HistoryStep) => {
      const current = editingRef.current
      const wrapper = wrapperRef.current
      if (!current || !wrapper) return
      const column = model.rows[current.row].cells
        .slice(0, current.cellIndex)
        .reduce((sum, cell) => sum + (cell.multiColumn?.columnSpan ?? 1), 0)
      const before = view.state.doc
      view.state.facet(documentHistory)(view, step)
      if (view.state.doc === before) return
      // Stay in the table, so that the next step also works.
      if (!wrapper.isConnected) {
        view.focus()
        return
      }
      wrapper.dispatchEvent(
        new CustomEvent(ACTION_EVENT, {
          detail: {
            action: { type: 'edit', row: current.row, column, clamp: true },
            changed: true,
            attempt: 0,
          },
        })
      )
    },
    [model, view, wrapperRef]
  )

  const leaveTable = useCallback(
    (side: 'before' | 'after') => {
      const { from, to } = positions.tabular
      const lengthBefore = view.state.doc.length
      setSelection(null)
      commitEditing(false)
      const { doc } = view.state
      view.focus()
      if (side === 'before') {
        const line = doc.lineAt(from)
        const blank = !view.state.sliceDoc(line.from, from).trim()
        moveBeyondBlock(view, blank ? line.from : from, false)
      } else {
        const end = to + doc.length - lengthBefore
        const line = doc.lineAt(end)
        const blank = !view.state.sliceDoc(end, line.to).trim()
        moveBeyondBlock(view, blank ? line.to : end, true)
      }
    },
    [commitEditing, positions.tabular, setSelection, view]
  )

  const leaveCell = useCallback(
    (direction: CellDirection, x = 0): boolean => {
      const current = editingRef.current
      if (!current) return false
      const { row } = current
      const start = model.rows[row].cells
        .slice(0, current.cellIndex)
        .reduce((sum, cell) => sum + (cell.multiColumn?.columnSpan ?? 1), 0)
      const { from, to } = model.getCellBoundaries(row, start)
      const lastRow = model.rows.length - 1
      const lastColumn = model.columns.length - 1
      const edit = (row: number, column: number, caret?: CaretPosition) => {
        requestAction({ type: 'edit', row, column, caret })
        return true
      }
      const leave = (side: 'before' | 'after') => {
        leaveTable(side)
        return true
      }

      switch (direction) {
        case 'next':
          return to < lastColumn ? edit(row, to + 1) : edit(row + 1, 0)
        case 'previous':
          if (from > 0) return edit(row, from - 1)
          return row > 0 && edit(row - 1, lastColumn)
        case 'left':
          if (from > 0) return edit(row, from - 1)
          return row > 0 ? edit(row - 1, lastColumn) : leave('before')
        case 'right':
          if (to < lastColumn) return edit(row, to + 1, 0)
          return row < lastRow ? edit(row + 1, 0, 0) : leave('after')
        case 'up':
          return row > 0
            ? edit(row - 1, from, { x, line: 'last' })
            : leave('before')
        case 'down':
          return row < lastRow
            ? edit(row + 1, from, { x, line: 'first' })
            : leave('after')
      }
    },
    [leaveTable, model, requestAction]
  )

  const pointerDown = useCallback(
    (
      event: React.MouseEvent,
      row: number,
      fromColumn: number,
      toColumn: number,
      inEditor = false
    ) => {
      if (event.button !== 0) return
      if (!inEditor) {
        event.preventDefault()
        document.getSelection()?.removeAllRanges()
      }
      activeTable = wrapperRef.current
      pointerStart = {
        wrapper: wrapperRef.current,
        x: event.clientX,
        y: event.clientY,
        row,
        fromColumn,
        toColumn,
        inEditor,
      }
      if (!inEditor) wrapperRef.current?.focus({ preventScroll: true })
    },
    [wrapperRef]
  )
  const pointerMove = useCallback(
    (event: React.MouseEvent, row: number, fromColumn: number) => {
      const start = pointerStart
      if (start?.wrapper !== wrapperRef.current || event.buttons !== 1) return
      const sameCell = row === start.row && fromColumn === start.fromColumn
      if (start.inEditor && sameCell) return
      const leavesEditor = start.inEditor
      start.inEditor = false
      if (!draggingRef.current) {
        const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y)
        if (distance < DRAG_THRESHOLD && sameCell) {
          return
        }
        draggingRef.current = true
        setDragging(true)
        setSelection(
          new TableSelection(
            { row: start.row, cell: start.fromColumn },
            { row: start.row, cell: start.toColumn }
          )
        )
      }
      event.preventDefault()
      document.getSelection()?.removeAllRanges()
      setSelection(
        new TableSelection(
          { row: start.row, cell: start.fromColumn },
          { row, cell: fromColumn }
        )
      )
      // Moving focus ends the edit and keeps the new selection.
      if (leavesEditor) wrapperRef.current?.focus({ preventScroll: true })
    },
    [setSelection, wrapperRef]
  )
  const pointerUp = useCallback(
    (event: React.MouseEvent, row: number, cellIndex: number, source: string) => {
      if (pointerStart?.wrapper !== wrapperRef.current) return
      const wasDragging = draggingRef.current
      pointerStart = null
      draggingRef.current = false
      setDragging(false)
      if (!wasDragging) {
        const bounds = model.getCellBoundaries(row, model.rows[row].cells
          .slice(0, cellIndex)
          .reduce((sum, cell) => sum + (cell.multiColumn?.columnSpan ?? 1), 0))
        setSelection(new TableSelection({ row, cell: bounds.from }))
        const caret = typesetSourcePosition(event.currentTarget, source, {
          x: event.clientX,
          y: event.clientY,
        })
        startEditing(row, cellIndex, source, source, caret ?? undefined)
      }
      // After the click was located, as this can move the table.
      hideSource()
    },
    [hideSource, model, setSelection, startEditing, wrapperRef]
  )

  const deleteSelection = useCallback(() => {
    const selection = selectionState
    if (!selection || view.state.readOnly) return
    const changes = deleteTableSelectionChanges(selection, model, positions)
    setSelection(null)
    keepExpanded()
    view.dispatch({
      annotations: isolateHistory.of('full'),
      changes,
      userEvent: 'delete',
    })
    view.focus?.()
    window.dispatchEvent(
      new CustomEvent('table-mutated', {
        detail: { ...(environment?.table ?? positions.tabular) },
      })
    )
  }, [
    environment,
    keepExpanded,
    model,
    positions,
    selectionState,
    setSelection,
    view,
  ])

  const pasteText = useCallback(
    (text: string) => {
      if (!selectionState || !text || view.state.readOnly) return
      const changes = pasteTableChanges(text, selectionState, model)
      if (changes.length) {
        keepExpanded()
        view.dispatch({ changes, userEvent: 'input.paste' })
      }
    },
    [keepExpanded, model, selectionState, view]
  )

  const dispatchCommand = useCallback(
    (command: () => void) => {
      editingRef.current = null
      setEditing(null)
      keepExpanded()
      command()
      view.focus?.()
      window.dispatchEvent(
        new CustomEvent('table-mutated', {
          detail: { ...(environment?.table ?? positions.tabular) },
        })
      )
    },
    [environment, keepExpanded, positions.tabular, view]
  )

  const runAction = useCallback(
    (action: TableAction) => {
      if (action.type === 'menu') {
        requestCommand(action)
        return
      }
      if (view.state.readOnly) return
      const { caret, clamp } = action
      const lastRow = model.rows.length - 1
      const lastColumn = model.columns.length - 1
      const row = clamp ? Math.min(action.row, lastRow) : action.row
      const column = clamp ? Math.min(action.column, lastColumn) : action.column
      if (row <= lastRow && column <= lastColumn) {
        const index = model.getCellIndex(row, column)
        const source = model.rows[row].cells[index].content.trim()
        startEditing(row, index, source, source, caret)
        return
      }
      // Moving past the end adds a row or column.
      if (row > lastRow) {
        const last = new TableSelection(
          { row: lastRow, cell: 0 },
          { row: lastRow, cell: lastColumn }
        )
        dispatchCommand(() => insertRow(view, last, positions, true, model))
      } else {
        const last = new TableSelection(
          { row: 0, cell: lastColumn },
          { row: lastRow, cell: lastColumn }
        )
        dispatchCommand(() => insertColumn(view, last, positions, true, model))
      }
      wrapperRef.current?.dispatchEvent(
        new CustomEvent(ACTION_EVENT, {
          detail: { action, changed: true, attempt: 0 },
        })
      )
    },
    [dispatchCommand, model, requestCommand, positions, startEditing, view,
      wrapperRef]
  )

  // A layout effect, so that a new table is ready as soon as it is rendered.
  useLayoutEffect(() => {
    const wrapper = wrapperRef.current
    if (!wrapper) return
    const onAction = (event: Event) => {
      const { action, changed, attempt } = (event as CustomEvent<{
        action: TableAction
        changed: boolean
        attempt: number
      }>).detail
      const { from } = environment?.table ?? positions.tabular
      const isCurrent =
        !changed ||
        view.state.sliceDoc(from, from + content.length) === content
      if (isCurrent) {
        runAction(action)
      } else if (attempt < MAX_ACTION_ATTEMPTS) {
        // A large document is still being parsed.
        window.setTimeout(() => {
          wrapper.dispatchEvent(
            new CustomEvent(ACTION_EVENT, {
              detail: { action, changed, attempt: attempt + 1 },
            })
          )
        }, ACTION_RETRY_DELAY)
      }
    }
    wrapper.addEventListener(ACTION_EVENT, onAction)
    return () => wrapper.removeEventListener(ACTION_EVENT, onAction)
  }, [content, environment, positions.tabular, runAction, view, wrapperRef])

  const toggleSelectedCells = useCallback(
    (command: '\\textbf' | '\\textit') => {
      if (!selectionState || view.state.readOnly) return false
      const { minX, maxX, minY, maxY } = selectionState.normalized()
      const ranges: SelectionRange[] = []
      model.iterateCells(minY, maxY, minX, maxX, cell => {
        ranges.push(EditorSelection.range(cell.from, cell.to))
      })
      if (!ranges.length) return false

      keepExpanded()
      for (const range of ranges.reverse()) {
        view.dispatch({ selection: EditorSelection.create([range]) })
        toggleRanges(command)(view)
      }
      keepExpanded()
      window.dispatchEvent(
        new CustomEvent('table-mutated', {
          detail: { ...(environment?.table ?? positions.tabular) },
        })
      )
      return true
    },
    [
      environment,
      keepExpanded,
      model,
      positions,
      selectionState,
      view,
    ]
  )

  useEffect(() => {
    const wrapper = wrapperRef.current
    if (!wrapper) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        if (
          activeTable === wrapper &&
          (event.ctrlKey || event.metaKey) &&
          event.key.toLowerCase() === 'z'
        ) {
          window.dispatchEvent(
            new CustomEvent('table-mutated', {
              detail: { ...(environment?.table ?? positions.tabular) },
            })
          )
        }
        return
      }
      if (activeTable !== wrapper || !selectionState) return
      const command = event.ctrlKey || event.metaKey
      const lower = event.key.toLowerCase()
      if (command && !event.altKey && (lower === 'b' || lower === 'i')) {
        if (editing) return
        if (toggleSelectedCells(lower === 'b' ? '\\textbf' : '\\textit')) {
          event.preventDefault(); event.stopPropagation()
        }
        return
      }
      if (editing) return
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault(); event.stopPropagation(); deleteSelection(); return
      }
      if (command && !event.altKey) {
        if (lower === 'a') {
          event.preventDefault(); event.stopPropagation()
          setSelection(new TableSelection(
            { row: 0, cell: 0 },
            { row: model.rows.length - 1, cell: model.columns.length - 1 }
          ))
        } else if (lower === 'c') {
          event.preventDefault(); event.stopPropagation()
          void navigator.clipboard.writeText(selectedText(selectionState))
        } else if (lower === 'v' && !view.state.readOnly) {
          event.preventDefault(); event.stopPropagation()
          void navigator.clipboard.readText().then(pasteText)
        } else if (lower === 'z') {
          event.preventDefault(); event.stopPropagation()
          const preserveScrollTop = view.scrollDOM.scrollTop
          view.state.facet(documentHistory)(view, event.shiftKey ? 'redo' : 'undo')
          window.dispatchEvent(
            new CustomEvent('table-mutated', {
              detail: {
                ...(environment?.table ?? positions.tabular),
                preserveScrollTop,
              },
            })
          )
        } else if (lower === 'y') {
          event.preventDefault(); event.stopPropagation()
          view.state.facet(documentHistory)(view, 'redo')
        }
        return
      }
      let next: TableSelection | null = null
      if (event.key === 'ArrowLeft') next = event.shiftKey ? selectionState.extend('left', model) : selectionState.moveLeft(model)
      else if (event.key === 'ArrowRight') next = event.shiftKey ? selectionState.extend('right', model) : selectionState.moveRight(model)
      else if (event.key === 'ArrowUp') next = event.shiftKey ? selectionState.extend('up', model) : selectionState.moveUp(model)
      else if (event.key === 'ArrowDown') next = event.shiftKey ? selectionState.extend('down', model) : selectionState.moveDown(model)
      else if (event.key === 'Tab') next = event.shiftKey ? selectionState.movePrevious(model) : selectionState.moveNext(model)
      else {
        const row = selectionState.to.row
        const index = model.getCellIndex(row, selectionState.to.cell)
        const source = model.rows[row].cells[index].content.trim()
        // Editing moves focus into the cell, which would receive this key too.
        if (event.key === 'Enter') {
          event.preventDefault(); event.stopPropagation()
          startEditing(row, index, source)
        } else if (event.key.length === 1 && !event.altKey && !view.state.readOnly) {
          event.preventDefault(); event.stopPropagation()
          startEditing(row, index, source, event.key)
        }
      }
      if (next) {
        event.preventDefault(); event.stopPropagation(); setSelection(next)
        const { row, cell } = next.to
        const position =
          parsed.cellPositions[row]?.[model.getCellIndex(row, cell)]
        if (position) reportCursor(position.from)
      }
    }
    const onCopy = (event: ClipboardEvent) => {
      if (activeTable !== wrapper || !selectionState || editing) return
      event.preventDefault(); event.stopPropagation()
      event.clipboardData?.setData('text/plain', selectedText(selectionState))
      if (!event.clipboardData) void navigator.clipboard.writeText(selectedText(selectionState))
    }
    const onPaste = (event: ClipboardEvent) => {
      if (activeTable !== wrapper || !selectionState || editing) return
      const text = event.clipboardData?.getData('text/plain')
      if (!text || view.state.readOnly) return
      event.preventDefault(); event.stopPropagation(); pasteText(text)
    }
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      if (wrapper.contains(target)) {
        exitOnMouseUp.current = false
        activeTable = wrapper
      } else {
        exitOnMouseUp.current = true
      }
    }
    const onMouseUp = () => {
      const exit = exitOnMouseUp.current
      exitOnMouseUp.current = false
      window.setTimeout(() => {
        pointerStart = null
        draggingRef.current = false
        setDragging(false)
        if (exit) {
          commitEditing(false)
          setSelection(null)
        }
      })
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('copy', onCopy, true)
    window.addEventListener('paste', onPaste, true)
    window.addEventListener('mousedown', onMouseDown, true)
    window.addEventListener('mouseup', onMouseUp, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('copy', onCopy, true)
      window.removeEventListener('paste', onPaste, true)
      window.removeEventListener('mousedown', onMouseDown, true)
      window.removeEventListener('mouseup', onMouseUp, true)
    }
  }, [commitEditing, deleteSelection, editing, environment, model, pasteText,
      positions.tabular, selectedText, selectionState, setSelection,
      startEditing, toggleSelectedCells, view, wrapperRef, parsed.cellPositions])

  useEffect(() => {
    const wrapper = wrapperRef.current
    if (selectionState && wrapper) activeTable = wrapper
    return () => {
      if (
        wrapper &&
        activeTable === wrapper &&
        !persistedSelections.has(wrapper) &&
        !persistedSelectionsByPosition.has(selectionKey)
      ) {
        activeTable = null
      }
    }
  }, [selectionKey, selectionState, wrapperRef])

  useEffect(() => {
    const onFormattingRequest = (event: Event) => {
      const command = (event as CustomEvent<{
        command?: '\\textbf' | '\\textit'
      }>).detail.command
      if (
        activeTable !== wrapperRef.current ||
        !selectionState ||
        editing ||
        !command
      ) return
      if (toggleSelectedCells(command)) event.preventDefault()
    }
    window.addEventListener('table-formatting-request', onFormattingRequest)
    return () =>
      window.removeEventListener('table-formatting-request', onFormattingRequest)
  }, [editing, selectionState, toggleSelectedCells, wrapperRef])

  useEffect(() => {
    if (!selectionState) return
    window.dispatchEvent(
      new CustomEvent('table-selection-changed', {
        detail: {
          text: selectedText(selectionState),
          formatting: selectedFormatting(selectionState),
        },
      })
    )
  }, [model, selectedFormatting, selectedText, selectionState])

  const selectionValue = useMemo<SelectionContextValue>(
    () => ({
      selection: selectionState,
      dragging,
      setSelection,
      pointerDown,
      pointerMove,
      pointerUp,
      dispatchCommand,
    }),
    [selectionState, dragging, setSelection, pointerDown, pointerMove, pointerUp, dispatchCommand]
  )
  const editingValue = useMemo<EditingContextValue>(
    () => ({
      editing,
      startEditing,
      updateDraft,
      commitEditing,
      cancelEditing,
      blurEditing,
      leaveCell,
      requestAction,
      hasDraft,
      reportCaret,
      stepHistory,
    }),
    [editing, startEditing, updateDraft, commitEditing, cancelEditing,
      blurEditing, leaveCell, requestAction, hasDraft, reportCaret,
      stepHistory]
  )
  return (
    <SelectionContext.Provider value={selectionValue}>
      <EditingContext.Provider value={editingValue}>
        {children}
      </EditingContext.Provider>
    </SelectionContext.Provider>
  )
}
