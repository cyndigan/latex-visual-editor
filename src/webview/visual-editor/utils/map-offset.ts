// Cells and titles show their source slightly differently than it is written,
// such as with a new line for \\. A position is found in the other version by
// matching up the words and signs that both have.

const TOKEN = /\\(?:[a-zA-Z]+|[\s\S])|[^\W_]+|\s+|[\s\S]/g

/** The position in `to` that corresponds to `offset` in `from`. */
export function mapOffset(from: string, to: string, offset: number): number {
  if (from === to) return Math.max(0, Math.min(offset, to.length))
  const a = [...from.matchAll(TOKEN)]
  const b = [...to.matchAll(TOKEN)]
  // The longest run of tokens that both have, in the same order.
  const common = a.map(() => new Array<number>(b.length).fill(0))
  const length = (i: number, j: number) => common[i]?.[j] ?? 0
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i][j] =
        a[i][0] === b[j][0]
          ? length(i + 1, j + 1) + 1
          : Math.max(length(i + 1, j), length(i, j + 1))
    }
  }
  // Where the last match before the position ends.
  let end = 0
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    const text = a[i][0]
    if (text === b[j][0]) {
      const start = a[i].index
      const stop = start + text.length
      if (offset >= start && offset < stop) return b[j].index + offset - start
      if (offset >= stop) end = b[j].index + text.length
      // Right after a match stays there, as before a line break.
      if (offset === stop) return end
      if (start > offset) return end
      i++
      j++
    } else if (length(i + 1, j) >= length(i, j + 1)) {
      // A position in text that only one version has moves to what follows.
      i++
    } else {
      j++
    }
  }
  return end
}
