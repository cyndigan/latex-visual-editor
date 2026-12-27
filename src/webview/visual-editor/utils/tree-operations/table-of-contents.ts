import { EditorState } from '@codemirror/state'
import { SyntaxNode, Tree } from '@lezer/common'

export type TocEntry = {
  /** LaTeX sectioning depth: -1 for \part, 0 for \chapter, 1 for \section */
  level: number
  /** Empty for entries that LaTeX does not number */
  number: string
  /** The braced argument holding the title shown in the contents */
  titleNode: SyntaxNode
  title: string
  /** Start of the command in the document */
  from: number
}

const levels = new Map<string, number>([
  ['part', -1],
  ['chapter', 0],
  ['section', 1],
  ['subsection', 2],
  ['subsubsection', 3],
  ['paragraph', 4],
  ['subparagraph', 5],
])

const romanNumeral = (value: number) => {
  let result = ''
  for (const [amount, numeral] of [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ] as const) {
    while (value >= amount) {
      result += numeral
      value -= amount
    }
  }
  return result
}

/** The deepest level listed, from `tocdepth` or the class default */
function tocDepth(source: string) {
  const setting = source.match(
    /^[^%\n]*\\setcounter\s*\{tocdepth\}\s*\{(-?\d+)\}/m
  )
  if (setting) {
    return Number(setting[1])
  }
  const documentClass = source.match(
    /^[^%\n]*\\documentclass\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/m
  )?.[1]
  return /book|report|memoir/.test(documentClass ?? '') ? 2 : 3
}

/**
 * Lists what LaTeX would put in the table of contents, as far as this file
 * shows it: sections in \input or \include files are not followed.
 */
export function getTocEntries(state: EditorState, tree: Tree): TocEntry[] {
  const entries: TocEntry[] = []
  const depth = tocDepth(state.doc.toString())
  // indexed by level; parts are counted separately as they reset nothing
  const counters = [0, 0, 0, 0, 0, 0]
  let part = 0
  let hasChapters = false
  let appendix = false

  const nextNumber = (level: number) => {
    if (level < 0) {
      return romanNumeral(++part)
    }
    hasChapters ||= level === 0
    counters[level]++
    counters.fill(0, level + 1)
    const numbers: (number | string)[] = counters.slice(
      hasChapters ? 0 : 1,
      level + 1
    )
    if (appendix && numbers[0]) {
      numbers[0] = String.fromCharCode(64 + Number(numbers[0]))
    }
    return numbers.join('.')
  }

  const addEntry = (
    level: number,
    number: string,
    titleNode: SyntaxNode,
    from: number
  ) => {
    // the argument without its braces or brackets
    const title = state.sliceDoc(titleNode.from + 1, titleNode.to - 1)
    if (level <= depth && title.trim()) {
      entries.push({ level, number, titleNode, title, from })
    }
  }

  tree.iterate({
    enter(nodeRef) {
      // headings in definitions are templates, not headings
      if (
        nodeRef.type.is('NewCommand') ||
        nodeRef.type.is('RenewCommand') ||
        nodeRef.type.is('NewEnvironment') ||
        nodeRef.type.is('RenewEnvironment') ||
        nodeRef.type.is('Def')
      ) {
        return false
      }

      if (nodeRef.type.is('SectioningCommand')) {
        const node = nodeRef.node
        const ctrlSeq = node.getChild('$CtrlSeq')
        const argument = node.getChild('SectioningArgument')
        if (!ctrlSeq || !argument?.getChild('CloseBrace')) return
        const name = state.sliceDoc(ctrlSeq.from, ctrlSeq.to).trim().slice(1)
        const level = levels.get(name.replace('*', ''))
        if (level === undefined) return
        // starred headings are left out
        if (state.sliceDoc(node.from, argument.from).includes('*')) return

        // \chapter and \section number their children even when not listed
        const number = nextNumber(level)
        // LaTeX numbers no deeper than the class's secnumdepth
        const shortTitle = node.getChild('OptionalArgument')
        addEntry(level, level <= 3 ? number : '', shortTitle ?? argument, node.from)
      } else if (nodeRef.type.is('UnknownCommand')) {
        const node = nodeRef.node
        const ctrlSeq = node.getChild('$CtrlSeq')
        if (!ctrlSeq) return
        const name = state.sliceDoc(ctrlSeq.from, ctrlSeq.to).trim()
        if (name === '\\appendix') {
          appendix = true
          counters.fill(0)
        } else if (name === '\\addcontentsline') {
          const [file, type, text] = node.getChildren('TextArgument')
          if (!file || !type || !text) return
          const argumentText = (argument: SyntaxNode) =>
            state.sliceDoc(argument.from + 1, argument.to - 1).trim()
          const level = levels.get(argumentText(type))
          if (argumentText(file) === 'toc' && level !== undefined) {
            addEntry(level, '', text, node.from)
          }
        }
      }
    },
  })

  return entries
}
