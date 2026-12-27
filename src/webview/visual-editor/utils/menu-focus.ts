// A context menu takes the focus while it is open. The editor in use keeps its
// text selection, so it must not close then.

let menuOpen = false

if (typeof window !== 'undefined') {
  const closed = () => (menuOpen = false)
  window.addEventListener('contextmenu', () => (menuOpen = true), true)
  window.addEventListener('mousedown', closed, true)
  window.addEventListener('keydown', closed, true)
  window.addEventListener('focus', closed)
}

/**
 * Whether an editor that lost focus did so to a context menu. It then gets the
 * focus back once the menu closes.
 */
export function lostFocusToMenu(editor: HTMLElement) {
  const active = document.activeElement
  if (!menuOpen || (active !== editor && active !== document.body)) return false
  window.addEventListener('focus', () => editor.focus(), { once: true })
  return true
}
