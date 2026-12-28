import { EditorView, WidgetType } from '@codemirror/view'
import { loadMathJax } from '../../../../mathjax/load-mathjax'
import { placeCaret, placeSelectionInsideBlock } from '../selection'
import type { EnterableWidget } from '../vertical-motion'
import { mathSourcePosition } from '../utils/source-position'

const DRAG_THRESHOLD = 4
// The widget currently shown by an element, which outlives individual widgets.
const widgets = new WeakMap<HTMLElement, MathWidget>()

export class MathWidget extends WidgetType implements EnterableWidget {
  cachedHeight: number | undefined = undefined

  constructor(
    public math: string,
    public displayMode: boolean,
    public preamble?: string,
    /** Where the math starts, relative to the widget's position. */
    public mathOffset = 0
  ) {
    super()
  }

  toDOM(view: EditorView) {
    const element = document.createElement(this.displayMode ? 'div' : 'span')
    element.classList.add('ol-cm-math')
    element.style.height = this.estimatedHeight + 'px'
    widgets.set(element, this)
    this.placeCaretOnClick(element, view)
    this.scheduleRender(element, view)
    // TODO: re-render on element resize
    return element
  }

  private scheduleRender(element: HTMLElement, view: EditorView) {
    // in a timeout so the element is attached and can be rendered for metrics
    window.setTimeout(() => {
      this.renderMath(element)
        .catch(() => {
          element.classList.add('ol-cm-math-error')
        })
        .finally(() => {
          view.requestMeasure()
        })
    })
  }

  private placeCaretOnClick(element: HTMLElement, view: EditorView) {
    let start: MouseEvent | null = null
    element.addEventListener('mousedown', event => {
      start = event.button === 0 ? event : null
    })
    element.addEventListener('mouseup', event => {
      const pressed = start
      start = null
      if (!pressed) return
      const widget = widgets.get(element) ?? this
      const moved = Math.hypot(
        event.clientX - pressed.clientX,
        event.clientY - pressed.clientY
      )
      // Dragging from inline math selects text.
      if (!widget.displayMode && moved > DRAG_THRESHOLD) return

      const offset = mathSourcePosition(element, widget.math, {
        x: event.clientX,
        y: event.clientY,
      })
      if (offset === null) {
        if (widget.displayMode) {
          event.preventDefault()
          view.dispatch(placeSelectionInsideBlock(view, event))
        }
        return
      }
      const position = view.posAtDOM(element) + widget.mathOffset + offset
      if (widget.displayMode) {
        event.preventDefault()
        placeCaret(view, event, position)
      } else {
        // after CodeMirror has finished handling the click
        window.setTimeout(() => placeCaret(view, event, position))
      }
    })
  }

  /** Shows the source, with the cursor on the line it moves into. */
  enter(view: EditorView, from: number, to: number, forward: boolean) {
    view.dispatch({
      selection: { anchor: forward ? from : to },
      scrollIntoView: true,
      userEvent: 'select',
    })
  }

  eq(widget: MathWidget) {
    return (
      widget.math === this.math &&
      widget.displayMode === this.displayMode &&
      widget.preamble === this.preamble &&
      widget.mathOffset === this.mathOffset
    )
  }

  updateDOM(element: HTMLElement, view: EditorView, from: MathWidget) {
    // Inline and display math use different elements.
    if (from.displayMode !== this.displayMode) return false
    widgets.set(element, this)
    element.classList.remove('ol-cm-math-error')
    this.scheduleRender(element, view)

    return true
  }

  ignoreEvent(event: Event) {
    // always enable mouseup to release the decorations
    if (event.type === 'mouseup') {
      return false
    }

    // inline math needs mousedown to set the selection
    if (!this.displayMode && event.type === 'mousedown') {
      return false
    }

    // ignore other events
    return true
  }

  get estimatedHeight() {
    return this.cachedHeight ?? this.math.split('\n').length * 40
  }

  coordsAt(element: HTMLElement) {
    return element.getBoundingClientRect()
  }

  async renderMath(element: HTMLElement) {
    const MathJax = await loadMathJax()

    // abandon if the element now shows other math, or has been removed
    // (an equal widget can take over the element, so don't rely on destroy())
    const isCurrent = () =>
      element.isConnected && widgets.get(element) === this
    if (!isCurrent()) return

    MathJax.texReset([0]) // equation numbering is disabled, but this is still needed
    if (this.preamble) {
      try {
        await MathJax.tex2svgPromise(this.preamble)
      } catch {
        // ignore errors thrown during parsing command definitions
      }
    }

    if (!isCurrent()) return

    const math = await MathJax.tex2svgPromise(this.math, {
      ...MathJax.getMetricsFor(element, this.displayMode),
      display: this.displayMode,
    })
    if (!isCurrent()) return
    element.replaceChildren(math)
    element.style.height = 'auto'
    this.cachedHeight = element.offsetHeight
  }
}
