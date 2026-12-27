// The lines of a table cell, as they are edited and as they are written in LaTeX.

export type CellLineStyle = {
  /** Paragraph columns can break lines without a nested tabular. */
  paragraph: boolean
  alignment: string
  /** A tabular that already surrounds the cell's content. */
  wrapper?: { prefix: string; suffix: string }
}

const TOKEN = /\\(?:[a-zA-Z]+\*?|[\s\S])|\s+|[\s\S]/g
const COMMENT = /(^|[^\\])(\\\\)*%/

/** Braces, environments and math that are open at the end of the text. */
function nesting(text: string) {
  const open: string[] = []
  let command = ''
  for (const [token] of text.matchAll(TOKEN)) {
    const top = open.at(-1)
    if (token === '$') top === '$' ? open.pop() : open.push('$')
    else if (token === '{') open.push(`${command}{`)
    else if (token === '\\(' || token === '\\[') open.push('$')
    else if (token === '\\begin') open.push('env')
    else if (token === '}' || token === '\\)' || token === '\\]' || token === '\\end') {
      open.pop()
    }
    command = /^\\[a-zA-Z]+\*?$/.test(token) ? token : ''
  }
  return open
}

/**
 * Turns the line breaks of a cell's source into newlines. `offset` converts a
 * position in the source into one in the returned text.
 */
export function toCellText(source: string) {
  // Joining lines would extend a comment over what follows it.
  if (COMMENT.test(source)) {
    return { text: source, offset: (position: number) => position }
  }
  let text = ''
  const offsets: number[] = []
  let depth = 0
  let math = false
  const tokens = [...source.matchAll(TOKEN)]
  for (let i = 0; i < tokens.length; i++) {
    const { 0: token, index } = tokens[i]
    const next = source.slice(index + token.length)
    const isBreak =
      depth === 0 &&
      !math &&
      (token === '\\newline' || (token === '\\\\' && !/^\s*[[*]/.test(next)))
    let replacement = token
    if (isBreak) {
      text = text.replace(/[ \t]+$/, '')
      replacement = '\n'
    } else if (/^\s+$/.test(token) && token.includes('\n')) {
      replacement = ' '
    }
    if (/^\s+$/.test(token) && text.endsWith('\n')) replacement = ''
    if (token === '{' || token === '\\begin') depth++
    if (token === '}' || token === '\\end') depth--
    if (token === '$') math = !math
    for (let j = 0; j < token.length; j++) {
      offsets.push(text.length + Math.min(j, replacement.length))
    }
    text += replacement
    // The empty group that ends \newline{} belongs to the break.
    if (isBreak && token === '\\newline' && next.startsWith('{}')) {
      offsets.push(text.length, text.length)
      i += 2
    }
  }
  offsets.push(text.length)
  return {
    text,
    offset: (position: number) =>
      offsets[Math.max(0, Math.min(position, source.length))],
  }
}

const isStack = (prefix: string) =>
  /^\\begin\{tabular\}\[t\]\{@\{\}[lcr]@\{\}\}\s*$/.test(prefix)

/** Writes the edited lines of a cell as LaTeX. */
export function fromCellText(
  text: string,
  { paragraph, alignment, wrapper }: CellLineStyle
): string {
  const lines = text.split('\n').map(line => line.trim())
  while (lines.length > 1 && !lines.at(-1)) lines.pop()
  // A tabular added for line breaks is no longer needed for a single line.
  if (lines.length === 1 && (!wrapper || isStack(wrapper.prefix))) {
    return lines[0]
  }
  if (!wrapper && paragraph) return lines.join(' \\newline ')

  const column = alignment === 'center' ? 'c' : alignment === 'right' ? 'r' : 'l'
  const { prefix, suffix } = wrapper ?? {
    prefix: `\\begin{tabular}[t]{@{}${column}@{}}`,
    suffix: '\\end{tabular}',
  }
  // \\ would read a following bracket or star as its argument.
  const rows = lines.map(line => (/^[[*]/.test(line) ? `{}${line}` : line))
  return `${prefix}${rows.join(' \\\\ ')}${suffix}`
}

/**
 * Where to break a line and what to insert, so that no formula or command is
 * split in two.
 */
export function lineBreakAt(text: string, position: number) {
  let at = position
  // Leave math, and step over braces that are about to close.
  while (
    at < text.length &&
    (nesting(text.slice(0, at)).includes('$') || text[at] === '}')
  ) {
    at++
  }
  const open = nesting(text.slice(0, at))
  // Close formatting commands before the break and reopen them after it.
  const commands = open.filter(group => group.startsWith('\\'))
  const before = '}'.repeat(commands.length)
  return {
    from: at,
    insert: `${before}\n${commands.join('')}`,
    cursor: at + before.length + 1 + commands.join('').length,
  }
}
