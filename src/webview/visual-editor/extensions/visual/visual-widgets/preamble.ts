import { EditorSelection, StateEffect } from '@codemirror/state'
import { EditorView, WidgetType } from '@codemirror/view'
import { SyntaxNode } from '@lezer/common'
import { codicon } from '../../../../adapters/codicon'

export type Preamble = {
  from: number
  to: number
  title?: {
    node: SyntaxNode
    content: string
  }
  authors: {
    node: SyntaxNode
    content: string
  }[]
}

export const collapsePreambleEffect = StateEffect.define<boolean>()

export class PreambleWidget extends WidgetType {
  constructor(public expanded: boolean) {
    super()
  }

  toDOM(view: EditorView): HTMLElement {
    const wrapper = document.createElement('div')
    wrapper.classList.add('ol-cm-preamble-wrapper')
    wrapper.classList.toggle('ol-cm-preamble-expanded', this.expanded)
    const element = document.createElement('div')
    wrapper.appendChild(element)
    element.classList.add('ol-cm-preamble-widget')
    const expandIcon = codicon('chevron-down')
    expandIcon.classList.add('ol-cm-preamble-expand-icon')
    const helpText = document.createElement('div')
    const textNode = document.createElement('span')
    textNode.classList.add('ol-cm-preamble-text')
    textNode.textContent = this.getToggleText(view)
    helpText.appendChild(textNode)
    element.append(helpText, expandIcon)

    element.addEventListener('mouseup', (event: MouseEvent) => {
      if (event.button !== 0) {
        return true
      }
      event.preventDefault()
      if (this.expanded) {
        view.dispatch({
          effects: collapsePreambleEffect.of(true),
        })
      } else {
        view.dispatch({
          selection: EditorSelection.cursor(0),
          scrollIntoView: true,
          userEvent: 'select',
        })
      }
    })

    return wrapper
  }

  ignoreEvent(event: Event): boolean {
    return event.type !== 'mouseup'
  }

  eq(other: PreambleWidget): boolean {
    return this.expanded === other.expanded
  }

  coordsAt(element: HTMLElement) {
    return element.getBoundingClientRect()
  }

  get estimatedHeight() {
    return this.expanded ? -1 : 44
  }

  getToggleText(view: EditorView) {
    if (this.expanded) {
      return view.state.phrase(`hide_document_preamble`)
    }
    return view.state.phrase(`show_document_preamble`)
  }
}
