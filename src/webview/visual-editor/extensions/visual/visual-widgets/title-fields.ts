// The parts of \title and \author arguments that are edited in place.

/** Splits outside braces, returning the parts and the separators between. */
function splitTopLevel(source: string, separator: RegExp) {
  const parts: { text: string; from: number }[] = []
  const separators: string[] = []
  const token = new RegExp(`(${separator.source})|\\\\[\\s\\S]|[{}]`, 'g')
  let depth = 0
  let from = 0
  for (const match of source.matchAll(token)) {
    if (match[1] !== undefined && depth === 0) {
      parts.push({ text: source.slice(from, match.index), from })
      separators.push(match[0])
      from = match.index + match[0].length
    } else if (match[0] === '{') depth++
    else if (match[0] === '}') depth--
  }
  parts.push({ text: source.slice(from), from })
  return { parts, separators }
}

const COMMENT = /(^|[^\\])(\\\\)*%/

/** The range of one author among those separated by \and. */
export function authorRange(argument: string, index: number) {
  const { parts } = splitTopLevel(argument, /\\and(?![a-zA-Z])/)
  const part = parts[index]
  if (!part) return null
  // The space around \and is not part of either name.
  const start = index > 0 ? part.text.length - part.text.trimStart().length : 0
  const text = part.text.slice(start)
  const length =
    index < parts.length - 1 ? text.trimEnd().length : text.length
  return { from: part.from + start, to: part.from + start + length }
}

/** Turns \\ into newlines, keeping how each line break was written. */
export function toFieldText(source: string) {
  // Joining lines would extend a comment over what follows it.
  if (COMMENT.test(source)) return { text: source, separators: null }
  const { parts, separators } = splitTopLevel(source, /[ \t\r\n]*\\\\[ \t\r\n]*/)
  return {
    text: parts.map(part => part.text.replace(/\s*\n\s*/g, ' ')).join('\n'),
    separators,
  }
}

export function fromFieldText(text: string, separators: string[] | null) {
  if (!separators) return text
  return text
    .split('\n')
    .reduce(
      (source, line, index) =>
        index ? source + (separators[index - 1] ?? ' \\\\ ') + line : line,
      ''
    )
}

/** Whether two field texts differ by more than space around lines. */
export function sameFieldText(a: string, b: string) {
  const trim = (text: string) =>
    text
      .split('\n')
      .map(line => line.trim())
      .join('\n')
  return trim(a) === trim(b)
}
