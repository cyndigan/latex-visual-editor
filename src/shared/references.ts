/** Finds what `\ref` and `\cite` commands point to, and describes it. */

export type ReferenceKind = 'label' | 'citation'

export type ReferencePreview = {
  title?: string
  /** LaTeX to typeset below the title. */
  source: string
  math: boolean
}

const MATH_ENVIRONMENTS =
  /^(?:equation|align|alignat|flalign|gather|multline|eqnarray|displaymath|math)\*?$/
const MAX_PREVIEW_LENGTH = 400

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const isCommented = (text: string, position: number) => {
  const line = text.slice(text.lastIndexOf('\n', position - 1) + 1, position)
  return /(?:^|[^\\])(?:\\\\)*%/.test(line)
}

/** Finds the definition of a label or citation key. */
export function findReferenceTarget(
  text: string,
  kind: ReferenceKind,
  key: string
): { from: number; to: number } | null {
  const name = escapeRegExp(key)
  const pattern =
    kind === 'label'
      ? `\\\\label(?:\\[[^\\]]*\\])?\\s*\\{\\s*${name}\\s*\\}|\\blabel\\s*=\\s*(?:\\{${name}\\}|${name}(?=[,\\]\\s]))`
      : `@\\w+\\s*[{(]\\s*${name}\\s*,|\\\\bibitem(?:\\[[^\\]]*\\])?\\s*\\{\\s*${name}\\s*\\}`
  for (const match of text.matchAll(new RegExp(pattern, 'g'))) {
    if (isCommented(text, match.index)) continue
    return { from: match.index, to: match.index + match[0].length }
  }
  return null
}

/** Returns the contents of the braces that open at a position. */
function bracedText(text: string, open: number): string | null {
  let depth = 0
  for (let index = open; index < text.length; index++) {
    if (text[index] === '\\') index++
    else if (text[index] === '{') depth++
    else if (text[index] === '}' && --depth === 0) {
      return text.slice(open + 1, index)
    }
  }
  return null
}

function commandArgument(text: string, command: RegExp): string | null {
  const match = command.exec(text)
  return match && bracedText(text, match.index + match[0].length - 1)
}

type Environment = { name: string; from: number; to: number }

/** Lists the environments around a position, outermost first. */
function enclosingEnvironments(text: string, position: number): Environment[] {
  const open: { name: string; from: number }[] = []
  const found: Environment[] = []
  for (const match of text.matchAll(/\\(begin|end)\s*\{([^}]*)\}/g)) {
    if (isCommented(text, match.index)) continue
    if (match[1] === 'begin') {
      open.push({ name: match[2], from: match.index })
      continue
    }
    const index = open.map(({ name }) => name).lastIndexOf(match[2])
    if (index < 0) continue
    const [{ name, from }] = open.splice(index)
    const to = match.index + match[0].length
    if (from <= position && to > position && name !== 'document') {
      found.push({ name, from, to })
    }
    if (match.index > position && !open.length) break
  }
  return found.sort((a, b) => a.from - b.from)
}

const shorten = (text: string) => {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= MAX_PREVIEW_LENGTH) return clean
  return `${clean.slice(0, MAX_PREVIEW_LENGTH).replace(/\s\S*$/, '')} …`
}

const withoutLabels = (text: string) =>
  text.replace(/\\label(?:\[[^\]]*\])?\s*\{[^}]*\}/g, '')

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1)

function labelPreview(text: string, position: number): ReferencePreview {
  const environments = enclosingEnvironments(text, position)
  const math = environments.find(({ name }) => MATH_ENVIRONMENTS.test(name))
  if (math) {
    return {
      source: withoutLabels(text.slice(math.from, math.to)),
      math: true,
    }
  }

  const environment = environments.at(-1)
  if (environment) {
    const content = text.slice(environment.from, environment.to)
    const title = capitalize(environment.name.replace(/\*$/, ''))
    const caption = commandArgument(
      content,
      /\\caption\*?(?:\[[^\]]*\])?\s*\{/
    )
    const body = content
      .replace(/^\\begin\s*\{[^}]*\}(?:\[[^\]]*\])?/, '')
      .replace(/\\end\s*\{[^}]*\}$/, '')
    // Without a caption, the source of a figure or listing says little.
    const isFloat = /^(?:figure|table|lstlisting|minted)\*?$/.test(
      environment.name
    )
    return {
      title,
      source: shorten(withoutLabels(caption ?? (isFloat ? '' : body))),
      math: false,
    }
  }

  const headings = [
    ...text
      .slice(0, position)
      .matchAll(
        /\\(part|chapter|(?:sub)*section|(?:sub)?paragraph)\*?(?:\[[^\]]*\])?\s*\{/g
      ),
  ].filter(match => !isCommented(text, match.index))
  const heading = headings.at(-1)
  return {
    title: heading ? capitalize(heading[1]) : 'Label',
    source: heading
      ? withoutLabels(
          bracedText(text, heading.index + heading[0].length - 1) ?? ''
        )
      : '',
    math: false,
  }
}

function bibliographyField(entry: string, name: string): string {
  const match = new RegExp(`[,\\s]${name}\\s*=\\s*`, 'i').exec(entry)
  if (!match) return ''
  const start = match.index + match[0].length
  const value =
    entry[start] === '{'
      ? (bracedText(entry, start) ?? '')
      : entry[start] === '"'
        ? entry.slice(start + 1, entry.indexOf('"', start + 1))
        : (/^[^,}\s]+/.exec(entry.slice(start))?.[0] ?? '')
  // Braces usually only protect capital letters.
  return shorten(value.includes('\\') ? value : value.replace(/[{}]/g, ''))
}

function citationPreview(
  text: string,
  target: { from: number; to: number }
): ReferencePreview {
  if (text.startsWith('\\bibitem', target.from)) {
    const rest = text.slice(target.to)
    const end = rest.search(/\\bibitem\b|\\end\s*\{/)
    return {
      source: shorten(end < 0 ? rest : rest.slice(0, end)),
      math: false,
    }
  }

  const open = text.slice(target.from).search(/[{(]/) + target.from
  const entry = bracedText(text, open) ?? text.slice(open, target.to + 2000)
  const people =
    bibliographyField(entry, 'author') || bibliographyField(entry, 'editor')
  const names = people.split(/\s+and\s+/).filter(Boolean)
  const authors =
    names.length > 3 ? `${names[0]} et al.` : names.join('; ')
  const venue = ['journal', 'journaltitle', 'booktitle', 'publisher']
    .map(name => bibliographyField(entry, name))
    .find(Boolean)
  const year =
    bibliographyField(entry, 'year') ||
    bibliographyField(entry, 'date').slice(0, 4)
  return {
    title: bibliographyField(entry, 'title') || undefined,
    source: [authors, venue, year].filter(Boolean).join(', '),
    math: false,
  }
}

/** Describes a target found by `findReferenceTarget`. */
export function describeReference(
  text: string,
  kind: ReferenceKind,
  target: { from: number; to: number }
): ReferencePreview {
  return kind === 'label'
    ? labelPreview(text, target.from)
    : citationPreview(text, target)
}
