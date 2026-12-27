/**
 * Maps a point in rendered LaTeX back to an offset in its source.
 *
 * MathJax labels every rendered node with the LaTeX it came from
 * (`data-latex`), and `typesetNodeIntoElement` records where its nodes came
 * from. Everything else is located by searching the source in reading order.
 */

type SourceRange = { from: number; to: number }
type Point = { x: number; y: number }
type MathLeaf = SourceRange & { element: Element }

const recordedOffsets = new WeakMap<Node, { from: number; to?: number }>()

/** Records where a rendered node starts (and ends, if its text differs). */
export const recordSourceOffset = (node: Node, from: number, to?: number) => {
  recordedOffsets.set(node, { from, to })
}

export const copySourceOffset = (source: Node, target: Node) => {
  const recorded = recordedOffsets.get(source)
  if (recorded) recordedOffsets.set(target, recorded)
}

/** Finds rendered LaTeX in the source, ignoring matches inside command names. */
class SourceSearch {
  private readonly hidden: Uint8Array

  constructor(readonly source: string) {
    this.hidden = new Uint8Array(source.length)
    const syntax =
      /\\begin\s*\{(?:array|tabular)\*?\}(?:\[[^\]]*\])?\{[^}]*\}|\\(?:begin|end|label)\s*\{[^}]*\}|\\[a-zA-Z]+|\\[^a-zA-Z]|%.*/g
    for (const match of source.matchAll(syntax)) {
      const start = match.index + (match[0].startsWith('%') ? 0 : 1)
      this.hidden.fill(1, start, match.index + match[0].length)
    }
  }

  find(text: string, from: number, to: number): SourceRange | null {
    if (!text) return null
    const endsWithCommand = /\\[a-zA-Z]+$/.test(text)
    let index = this.source.indexOf(text, from)
    while (index >= 0 && index + text.length <= to) {
      const end = index + text.length
      const isPrefix =
        endsWithCommand && /[a-zA-Z]/.test(this.source[end] ?? '')
      if (!this.hidden[index] && !isPrefix) return { from: index, to: end }
      index = this.source.indexOf(text, index + 1)
    }
    return null
  }
}

const isMathNode = (element: Element) => element.hasAttribute('data-mml-node')

/** Lists the children of a rendered math node in source order. */
function childrenInSourceOrder(
  parent: Element,
  search: SourceSearch,
  from: number,
  to: number
): Element[] {
  const children = [...parent.children]
  const type = parent.getAttribute('data-mml-node')
  if (type !== 'msubsup' && type !== 'munderover') return children
  const parts = children.filter(isMathNode)
  if (parts.length !== 3) return children

  // MathJax draws x_a^b as base, b, a but \sum_a^b as base, a, b.
  const [base, second, third] = parts
  const [lower, upper] =
    type === 'msubsup' ? [third, second] : [second, third]
  const baseRange = search.find(base.getAttribute('data-latex') ?? '', from, to)
  const scripts = search.source.slice(baseRange?.to ?? from, to)
  const lowerFirst = /^[^_^]*_/.test(scripts)
  return lowerFirst ? [base, lower, upper] : [base, upper, lower]
}

/** Finds the source of each symbol in rendered math. */
export function mathLeaves(
  container: Element,
  source: string,
  range: SourceRange = { from: 0, to: source.length },
  search = new SourceSearch(source)
): MathLeaf[] {
  const leaves: (MathLeaf & { matched: boolean })[] = []

  const visit = (
    parent: Element,
    from: number,
    to: number,
    cursor: number
  ): number => {
    const children = childrenInSourceOrder(parent, search, from, to)
    for (const [index, child] of children.entries()) {
      const latex = child.getAttribute('data-latex')
      const match = latex
        ? (search.find(latex, cursor, to) ?? search.find(latex, from, to))
        : null
      if (child.querySelector('[data-mml-node]')) {
        if (match) {
          visit(child, match.from, match.to, match.from)
          cursor = Math.max(cursor, match.to)
        } else if (latex) {
          // From a macro: only its arguments can be found, before what follows.
          let limit = to
          for (const sibling of children.slice(index + 1)) {
            const next = search.find(
              sibling.getAttribute('data-latex') ?? '',
              cursor,
              to
            )
            if (next) {
              limit = next.from
              break
            }
          }
          cursor = visit(child, cursor, limit, cursor)
        } else {
          cursor = visit(child, from, to, cursor)
        }
      } else if (latex && isMathNode(child)) {
        leaves.push({
          element: child,
          from: match?.from ?? cursor,
          to: match?.to ?? to,
          matched: Boolean(match),
        })
        if (match) cursor = Math.max(cursor, match.to)
      }
    }
    return cursor
  }
  visit(container, range.from, range.to, range.from)

  // Symbols produced by a macro are not in the source themselves, so use the
  // macros that lie between their neighbours.
  for (let start = 0; start < leaves.length; start++) {
    if (leaves[start].matched) continue
    let end = start
    while (end < leaves.length && !leaves[end].matched) end++
    const group = leaves.slice(start, end)
    const { from, to } = group[0]
    const next = leaves[end]
    const gap = source.slice(
      from,
      next && next.from >= from ? Math.min(to, next.from) : to
    )
    const macros = [...gap.matchAll(/\\(?!(?:begin|end|label)\b)[a-zA-Z]+/g)]
    group.forEach((leaf, index) => {
      const macro = macros.length === group.length ? macros[index] : macros[0]
      if (macro) {
        leaf.from = from + macro.index
        leaf.to = leaf.from + macro[0].length
      } else {
        leaf.from = from + gap.length - gap.trimStart().length
        leaf.to = Math.max(leaf.from, from + gap.trimEnd().length)
      }
    })
    start = end
  }
  return leaves
}

const distance = (value: number, start: number, end: number) =>
  Math.max(start - value, 0, value - end)

const isAfterMiddle = (x: number, rect: DOMRect) =>
  x > rect.left + rect.width / 2

/** Finds the offset within one rendered symbol, number or piece of text. */
function offsetInLeaf(leaf: MathLeaf, source: string, x: number): number {
  const latex = source.slice(leaf.from, leaf.to)
  const argument = /^(\\[a-zA-Z]+\*?\s*\{)([^{}\\]*)\}$/.exec(latex)
  const text = argument ? argument[2] : latex
  const start = leaf.from + (argument ? argument[1].length : 0)

  if (argument || !latex.startsWith('\\')) {
    const glyphs = [...leaf.element.querySelectorAll('[data-c]')]
    if (glyphs.length === text.length) {
      const index = glyphs.findIndex(
        glyph => !isAfterMiddle(x, glyph.getBoundingClientRect())
      )
      return start + (index < 0 ? text.length : index)
    }
    if (text.length > 1) {
      const rect = leaf.element.getBoundingClientRect()
      const fraction = rect.width ? (x - rect.left) / rect.width : 1
      return (
        start + Math.round(Math.min(1, Math.max(0, fraction)) * text.length)
      )
    }
  }
  return isAfterMiddle(x, leaf.element.getBoundingClientRect())
    ? leaf.to
    : leaf.from
}

function nearestInMath(
  leaves: MathLeaf[],
  source: string,
  { x, y }: Point
): number | null {
  let nearest: MathLeaf | null = null
  let nearestDistance = Number.POSITIVE_INFINITY
  for (const leaf of leaves) {
    const rect = leaf.element.getBoundingClientRect()
    // Prefer symbols on the same row of a multi-line formula.
    const current = Math.hypot(
      distance(x, rect.left, rect.right),
      distance(y, rect.top, rect.bottom) * 3
    )
    if (current < nearestDistance) {
      nearest = leaf
      nearestDistance = current
    }
  }
  return nearest && offsetInLeaf(nearest, source, x)
}

/** Finds the source offset for a point in a formula rendered by MathJax. */
export const mathSourcePosition = (
  container: Element,
  source: string,
  point: Point
): number | null => nearestInMath(mathLeaves(container, source), source, point)

/**
 * Finds the source offset for a point in content rendered by
 * `typesetNodeIntoElement`, including formulas inside it.
 */
export function typesetSourcePosition(
  element: Element,
  source: string,
  point: Point
): number | null {
  const search = new SourceSearch(source)
  let cursor = 0
  let best: { dy: number; dx: number; position: () => number | null } | null =
    null

  const consider = (rect: DOMRect, position: () => number | null) => {
    const dx = distance(point.x, rect.left, rect.right)
    const dy = distance(point.y, rect.top, rect.bottom)
    // The row is decided first, as when clicking in ordinary text.
    if (!best || dy < best.dy || (dy === best.dy && dx < best.dx)) {
      best = { dy, dx, position }
    }
  }

  const visitText = (node: Text) => {
    const recorded = recordedOffsets.get(node)
    const range = recorded
      ? { from: recorded.from, to: recorded.to ?? recorded.from + node.length }
      : search.find(node.data, cursor, source.length)
    if (!range) return
    cursor = range.to
    const verbatim = range.to - range.from === node.length
    const characters = document.createRange()
    for (let index = 0; index < node.length; index++) {
      characters.setStart(node, index)
      characters.setEnd(node, index + 1)
      for (const rect of characters.getClientRects()) {
        consider(rect, () => {
          const after = isAfterMiddle(point.x, rect)
          if (verbatim) return range.from + index + (after ? 1 : 0)
          return after ? range.to : range.from
        })
      }
    }
  }

  const visit = (parent: Element) => {
    for (const child of parent.childNodes) {
      if (child instanceof Text) {
        visitText(child)
      } else if (child instanceof Element) {
        cursor = recordedOffsets.get(child)?.from ?? cursor
        if (child.localName !== 'mjx-container') {
          visit(child)
          continue
        }
        const latex = child
          .querySelector('[data-latex]')
          ?.getAttribute('data-latex')
        const range = search.find(latex ?? '', cursor, source.length)
        if (!range) continue
        cursor = range.to
        consider(child.getBoundingClientRect(), () =>
          nearestInMath(
            mathLeaves(child, source, range, search),
            source,
            point
          )
        )
      }
    }
  }
  cursor = recordedOffsets.get(element)?.from ?? 0
  visit(element)
  return (best as { position: () => number | null } | null)?.position() ?? null
}
