import type { EditorState } from '@codemirror/state'
import { EditorView, WidgetType } from '@codemirror/view'
import { SyntaxNode } from '@lezer/common'
import { loadMathJax } from '../../../../mathjax/load-mathjax'
import { placeCaret } from '../selection'
import { typesetSourcePosition } from '../utils/source-position'
import { fieldContains, openFieldEditor, type Field } from './title-editor'
import { typesetNodeIntoElement } from '../utils/typeset-content'

type Preamble = {
  title?: {
    node: SyntaxNode
    content: string
  }
  authors: {
    node: SyntaxNode
    content: string
  }[]
}

export class MakeTitleWidget extends WidgetType {
  destroyed = false

  constructor(public preamble: Preamble) {
    super()
  }

  toDOM(view: EditorView) {
    this.destroyed = false
    const element = document.createElement('div')
    element.classList.add('ol-cm-maketitle')
    widgets.set(element, this)
    this.buildContent(view, element)
    const restore = (event: Event) => {
      const position = (event as CustomEvent<number>).detail
      for (const { field, fieldElement } of fieldsOf(element)) {
        if (fieldContains(view.state, field, position)) {
          edit(view, element, field, fieldElement, position)
          return
        }
      }
    }
    window.addEventListener('restore-cursor', restore)
    listeners.set(element, restore)
    return element
  }

  eq(widget: MakeTitleWidget) {
    return isShallowEqualPreamble(widget.preamble, this.preamble)
  }

  updateDOM(element: HTMLElement, view: EditorView): boolean {
    this.destroyed = false
    widgets.set(element, this)
    const open = editors.get(element)
    // Rebuilding would close the editor being typed in.
    if (open) open.sync()
    else this.rebuild(view, element)
    view.requestMeasure()
    return true
  }

  rebuild(view: EditorView, element: HTMLElement) {
    element.textContent = ''
    this.buildContent(view, element)
    view.requestMeasure()
  }

  ignoreEvent(event: Event) {
    const inEditor =
      event.target instanceof Element &&
      event.target.closest('.ol-cm-field-editor')
    return Boolean(inEditor) || event.type !== 'mouseup'
  }

  destroy(element: HTMLElement) {
    this.destroyed = true
    const restore = listeners.get(element)
    if (restore) window.removeEventListener('restore-cursor', restore)
    editors.get(element)?.editor.destroy()
    editors.delete(element)
  }

  coordsAt(element: HTMLElement) {
    return element.getBoundingClientRect()
  }

  buildContent(view: EditorView, element: HTMLElement) {
    shownFields.set(element, [])
    if (this.preamble.title) {
      const titleElement = buildTitleElement(
        view.state,
        this.preamble.title.node
      )
      element.append(titleElement)
      editOnClick(view, element, { command: 'Title' }, () =>
        element.querySelector<HTMLElement>('.ol-cm-title')
      )

      // render equations
      loadMathJax()
        .then(async MathJax => {
          if (!this.destroyed) {
            await MathJax.typesetPromise([element])
            view.requestMeasure()
            MathJax.typesetClear([element])
          }
        })
        .catch(() => {
          element.classList.add('ol-cm-error')
        })
    }

    if (this.preamble.authors.length) {
      const { authorsElement, fields } = buildAuthorsElement(
        this.preamble.authors,
        view
      )
      element.append(authorsElement)
      fields.forEach((field, index) =>
        editOnClick(
          view,
          element,
          field,
          () => element.querySelectorAll<HTMLElement>('.ol-cm-author')[index]
        )
      )
    }
  }
}

type FieldEditor = NonNullable<ReturnType<typeof openFieldEditor>>

// The widget and editor of an element, which outlives individual widgets.
const widgets = new WeakMap<HTMLElement, MakeTitleWidget>()
const editors = new WeakMap<HTMLElement, FieldEditor>()
const listeners = new WeakMap<HTMLElement, (event: Event) => void>()

type ShownField = {
  field: Field
  fieldElement: () => HTMLElement | null | undefined
}
const shownFields = new WeakMap<HTMLElement, ShownField[]>()
const fieldsOf = (element: HTMLElement) => shownFields.get(element) ?? []

/** Opens the editor of a field, with the caret at a click or position. */
function edit(
  view: EditorView,
  element: HTMLElement,
  field: Field,
  fieldElement: ShownField['fieldElement'],
  caret: { x: number; y: number } | number
) {
  closeEditor(view, element)
  // Closing another field renders this one anew.
  const current = fieldElement()
  if (!current) return
  const opened = openFieldEditor(view, current, field, caret, () => {
    if (editors.get(element) === opened) closeEditor(view, element)
  })
  if (opened) editors.set(element, opened)
  view.requestMeasure()
}

function closeEditor(view: EditorView, element: HTMLElement) {
  const open = editors.get(element)
  if (!open) return
  editors.delete(element)
  open.editor.destroy()
  const widget = widgets.get(element)
  if (widget && element.isConnected) widget.rebuild(view, element)
}

/** Edits a field in place when it is clicked. */
function editOnClick(
  view: EditorView,
  element: HTMLElement,
  field: Field,
  fieldElement: () => HTMLElement | null | undefined
) {
  const target = fieldElement()
  if (!target) return
  fieldsOf(element).push({ field, fieldElement })
  target.addEventListener('mousedown', event => {
    // Keeps focus in another field until this one opens.
    if (!target.classList.contains('ol-cm-field-editor')) event.preventDefault()
  })
  target.addEventListener('mouseup', event => {
    if (
      event.button !== 0 ||
      view.state.readOnly ||
      target.classList.contains('ol-cm-field-editor')
    ) {
      return
    }
    event.preventDefault()
    edit(view, element, field, fieldElement, {
      x: event.clientX,
      y: event.clientY,
    })
  })
}

export function placeCaretInArgument(
  view: EditorView,
  event: MouseEvent,
  element: HTMLElement,
  argument: SyntaxNode | null | undefined
) {
  if (!argument || event.button !== 0) return
  const source = view.state.sliceDoc(argument.from, argument.to)
  const offset =
    typesetSourcePosition(element, source, {
      x: event.clientX,
      y: event.clientY,
    }) ?? 1
  event.preventDefault()
  placeCaret(view, event, argument.from + offset)
}

function isShallowEqualPreamble(a: Preamble, b: Preamble) {
  if (a.title?.content !== b.title?.content) {
    return false // title changed
  }

  if (a.authors.length !== b.authors.length) {
    return false // number of authors changed
  }

  for (let i = 0; i < a.authors.length; i++) {
    if (a.authors[i].content !== b.authors[i].content) {
      return false // author changed
    }
  }

  return true
}

function buildTitleElement(
  state: EditorState,
  argumentNode: SyntaxNode
): HTMLDivElement {
  const element = document.createElement('div')
  element.classList.add('ol-cm-title')
  typesetNodeIntoElement(argumentNode, element, state)
  return element
}

function buildAuthorsElement(
  authors: { node: SyntaxNode; content: string }[],
  view: EditorView
) {
  const authorsElement = document.createElement('div')
  authorsElement.classList.add('ol-cm-authors')

  const fields: Field[] = []
  for (const [argument, { node }] of authors.entries()) {
    const typesettedAuthors = document.createElement('div')
    typesetNodeIntoElement(node, typesettedAuthors, view.state)

    let part = 0
    const addAuthor = () => {
      const author = document.createElement('div')
      author.classList.add('ol-cm-author')
      fields.push({ command: 'Author', argument, author: part++ })
      authorsElement.append(author)
      return author
    }
    let currentAuthor = addAuthor()

    while (typesettedAuthors.firstChild) {
      const child = typesettedAuthors.firstChild
      if (
        child instanceof HTMLElement &&
        child.classList.contains('ol-cm-command-and')
      ) {
        currentAuthor = addAuthor()
        child.remove()
      } else {
        currentAuthor.append(child)
      }
    }
  }

  return { authorsElement, fields }
}
