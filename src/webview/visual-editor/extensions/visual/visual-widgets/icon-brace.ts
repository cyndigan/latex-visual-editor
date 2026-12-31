import { WidgetType } from '@codemirror/view'
import { codicon } from '../../../../adapters/codicon'

export class IconBraceWidget extends WidgetType {
  /** `icon` names a codicon, and `suffix` is text shown after it. */
  constructor(private icon: string, private suffix = '') {
    super()
  }

  toDOM() {
    const element = document.createElement('span')
    element.classList.add('ol-cm-brace')
    element.classList.add('ol-cm-icon-brace')
    element.append(codicon(this.icon), this.suffix)
    return element
  }

  ignoreEvent(event: Event): boolean {
    return event.type !== 'mousedown' && event.type !== 'mouseup'
  }

  eq(widget: IconBraceWidget) {
    return widget.icon === this.icon && widget.suffix === this.suffix
  }

  updateDOM(element: HTMLElement): boolean {
    element.replaceChildren(codicon(this.icon), this.suffix)
    return true
  }

  coordsAt(element: HTMLElement) {
    return element.getBoundingClientRect()
  }
}
