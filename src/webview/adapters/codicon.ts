/** Creates an icon from VS Code's icon font. */
export function codicon(name: string): HTMLElement {
  const element = document.createElement('span')
  element.className = `codicon codicon-${name}`
  element.setAttribute('aria-hidden', 'true')
  return element
}
