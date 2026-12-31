import { syntaxTree } from '@codemirror/language'
import { type EditorState, Prec } from '@codemirror/state'
import {
  EditorView,
  hoverTooltip,
  ViewPlugin,
} from '@codemirror/view'
import {
  describeReference,
  findReferenceTarget,
  type ReferenceKind,
  type ReferencePreview,
} from '../../../shared/references'
import { loadMathJax } from '../../mathjax/load-mathjax'
import { renderTableCellContent } from '../components/table-generator/rich-content'

type Reference = {
  kind: ReferenceKind
  key: string
  from: number
  to: number
}

type Options = {
  /** Describes a reference to another file. */
  describe(kind: ReferenceKind, key: string): Promise<ReferencePreview | null>
  /** Opens a reference to another file. */
  open(kind: ReferenceKind, key: string): void
  /** Shows a position in this document. */
  reveal(position: number): void
}

/** Finds the reference at a position, including which of its keys. */
export function referenceAt(
  state: EditorState,
  position: number
): Reference | null {
  let node = syntaxTree(state).resolveInner(position, 1)
  while (!node.type.is('Ref') && !node.type.is('Cite')) {
    if (!node.parent) return null
    node = node.parent
  }
  const kind = node.type.is('Ref') ? 'label' : 'citation'
  const argument = node
    .getChild(kind === 'label' ? 'RefArgument' : 'BibKeyArgument')
    ?.getChild('ShortTextArgument')
  if (!argument) return null

  let from = argument.from + 1
  let reference: Reference | null = null
  for (const part of state.sliceDoc(from, argument.to - 1).split(',')) {
    const key = part.trim()
    const start = from + part.indexOf(key)
    from += part.length + 1
    if (!key) continue
    // Outside the keys, such as on the icon, use the first one.
    if (!reference || (position >= start && position < from)) {
      reference = { kind, key, from: start, to: start + key.length }
    }
  }
  return reference
}

async function typeset(element: HTMLElement, preview: ReferencePreview) {
  const MathJax = await loadMathJax()
  if (!preview.math) {
    await MathJax.typesetPromise([element])
    MathJax.typesetClear([element])
    return
  }
  MathJax.texReset([0])
  element.replaceChildren(
    await MathJax.tex2svgPromise(preview.source, { display: true })
  )
}

function createPreview(preview: ReferencePreview, view: EditorView) {
  const dom = document.createElement('div')
  dom.className = 'latex-math-preview latex-reference-preview'
  if (preview.title) {
    const title = document.createElement('strong')
    renderTableCellContent(preview.title, title)
    dom.append(title)
  }
  const content = document.createElement('div')
  if (preview.math) content.textContent = preview.source
  else renderTableCellContent(preview.source, content)
  if (preview.source) dom.append(content)
  void typeset(preview.math ? content : dom, preview)
    .catch(() => {})
    .finally(() => view.requestMeasure())
  return dom
}

const LINK_MODE_CLASS = 'latex-link-mode'

/** Shows references as links while Ctrl or Cmd is held. */
const linkMode = ViewPlugin.define(view => {
  const update = (event: KeyboardEvent | MouseEvent) =>
    view.dom.classList.toggle(LINK_MODE_CLASS, event.ctrlKey || event.metaKey)
  const reset = () => view.dom.classList.remove(LINK_MODE_CLASS)
  window.addEventListener('keydown', update, true)
  window.addEventListener('keyup', update, true)
  window.addEventListener('blur', reset)
  view.dom.addEventListener('mousemove', update)
  return {
    destroy() {
      window.removeEventListener('keydown', update, true)
      window.removeEventListener('keyup', update, true)
      window.removeEventListener('blur', reset)
      view.dom.removeEventListener('mousemove', update)
    },
  }
})

/** Previews references on hover and follows them on Ctrl/Cmd+click. */
export const referenceLinks = (options: Options) => [
  linkMode,
  Prec.highest(
    EditorView.domEventHandlers({
      mousedown(event, view) {
        if (event.button !== 0 || !(event.ctrlKey || event.metaKey)) return
        const position = view.posAtCoords({
          x: event.clientX,
          y: event.clientY,
        })
        const reference =
          position === null ? null : referenceAt(view.state, position)
        if (!reference) return

        event.preventDefault()
        const { kind, key } = reference
        const target = findReferenceTarget(
          view.state.doc.toString(),
          kind,
          key
        )
        if (target) options.reveal(target.from)
        else options.open(kind, key)
        return true
      },
    })
  ),
  hoverTooltip(async (view, position) => {
    const reference = referenceAt(view.state, position)
    if (!reference) return null
    const { kind, key, from, to } = reference
    const text = view.state.doc.toString()
    const target = findReferenceTarget(text, kind, key)
    const preview = target
      ? describeReference(text, kind, target)
      : await options.describe(kind, key)
    if (!preview) return null
    return {
      pos: from,
      end: to,
      above: true,
      create: view => ({ dom: createPreview(preview, view) }),
    }
  }),
  EditorView.baseTheme({
    '.latex-reference-preview': {
      padding: '4px 8px',
      fontFamily: 'var(--vscode-font-family)',
      '& strong': { display: 'block' },
    },
    [`&.${LINK_MODE_CLASS} .ol-cm-reference`]: {
      cursor: 'pointer',
      color: 'var(--vscode-textLink-foreground)',
      '&:hover': { textDecoration: 'underline' },
    },
  }),
]
