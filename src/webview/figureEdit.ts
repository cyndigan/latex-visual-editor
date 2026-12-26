import type { FigureData } from './visual-editor/extensions/figure-modal'

export type FigureFields = {
  path: string
  /** Empty when the figure has no width, or a size the dialog cannot show. */
  width: string
  placement: string
  caption: string
  label: string
}

export type SourceChange = { from: number; to: number; insert: string }

type Range = { from: number; to: number }
type SliceSource = (from: number, to: number) => string

const SIZE_OPTIONS = new Set(['width', 'height', 'totalheight', 'scale'])

/**
 * Reads the values shown in the figure dialog.
 */
export function readFigureFields(
  slice: SliceSource,
  figure: FigureData
): FigureFields {
  return {
    path: figure.file.path,
    width: figure.width === undefined ? '' : String(figure.width),
    placement: placementRange(slice, figure).value,
    caption: argumentText(slice, figure.caption),
    label: argumentText(slice, figure.label),
  }
}

/**
 * Returns replacements for only the figure parts that differ between the
 * initial and edited dialog values, leaving all other source untouched.
 */
export function figureEditChanges(
  slice: SliceSource,
  figure: FigureData,
  initial: FigureFields,
  next: FigureFields
): SourceChange[] {
  const changes: SourceChange[] = []

  if (next.placement !== initial.placement) {
    const { from, to } = placementRange(slice, figure)
    changes.push({
      from,
      to,
      insert: next.placement ? `[${next.placement}]` : '',
    })
  }
  if (next.path !== initial.path) {
    changes.push(...pathChanges(slice, figure, next.path))
  }
  if (next.width !== initial.width && next.width) {
    changes.push(widthChange(slice, figure, next.width))
  }
  changes.push(...captionAndLabelChanges(slice, figure, initial, next))

  return changes.sort((a, b) => a.from - b.from)
}

function placementRange(
  slice: SliceSource,
  figure: FigureData
): Range & { value: string } {
  const source = slice(figure.from, figure.to)
  const begin = /^\\begin\s*\{[^}]*\}/.exec(source)?.[0].length ?? 0
  const option = /^[ \t]*\[([^\]]*)\]/.exec(source.slice(begin))
  const from = figure.from + begin
  return {
    from,
    to: from + (option?.[0].length ?? 0),
    value: option?.[1] ?? '',
  }
}

function pathChanges(
  slice: SliceSource,
  figure: FigureData,
  path: string
): SourceChange[] {
  const isSvg = (value: string) => /\.svg$/i.test(value)
  const changes: SourceChange[] = []
  if (isSvg(path) !== isSvg(figure.file.path)) {
    const { from, to } = figure.graphicsCommand
    const name = /^\\[A-Za-z]+\*?/.exec(slice(from, to))?.[0] ?? ''
    changes.push({
      from,
      to: from + name.length,
      insert: isSvg(path) ? '\\includesvg' : '\\includegraphics',
    })
  }
  changes.push({
    from: figure.file.from,
    to: figure.file.to,
    insert: isSvg(path) ? path.replace(/\.svg$/i, '') : path,
  })
  return changes
}

function widthChange(
  slice: SliceSource,
  figure: FigureData,
  width: string
): SourceChange {
  const range = figure.graphicsCommandArguments
  if (range) {
    return { ...range, insert: replaceWidth(slice(range.from, range.to), width) }
  }
  const { from, to } = figure.graphicsCommand
  const command = slice(from, to)
  const name = /^\\[A-Za-z]+\*?/.exec(command)?.[0].length ?? 0
  const emptyOption = /^\s*\[\s*\]/.exec(command.slice(name))?.[0].length ?? 0
  return {
    from: from + name,
    to: from + name + emptyOption,
    insert: `[width=${width}\\linewidth]`,
  }
}

/**
 * Changes a relative width in place. Any other size is replaced, because it
 * would conflict with the requested width. Unrelated options are preserved.
 */
function replaceWidth(options: string, width: string): string {
  const parts = splitOptions(options)
  const relative = /^(\s*width\s*=\s*)(?:\d+\.?\d*|\.\d+)?(\s*\\[A-Za-z]+\s*)$/
  const index = parts.findIndex(part => relative.test(part))
  if (index >= 0) {
    parts[index] = parts[index].replace(
      relative,
      (_match, before: string, unit: string) => before + width + unit
    )
    return parts.join(',')
  }
  const isSize = (part: string) => SIZE_OPTIONS.has(part.split('=')[0].trim())
  const position = Math.max(0, parts.findIndex(isSize))
  const kept = parts.filter(part => part.trim() && !isSize(part))
  kept.splice(position, 0, `width=${width}\\linewidth`)
  return kept.join(',')
}

function splitOptions(options: string): string[] {
  const parts = ['']
  let depth = 0
  for (const character of options) {
    if (character === '{') depth += 1
    else if (character === '}') depth -= 1
    if (character === ',' && depth === 0) parts.push('')
    else parts[parts.length - 1] += character
  }
  return parts
}

function captionAndLabelChanges(
  slice: SliceSource,
  figure: FigureData,
  initial: FigureFields,
  next: FigureFields
): SourceChange[] {
  const captionChanged = next.caption !== initial.caption
  const labelChanged = next.label !== initial.label
  const { caption, label } = figure
  const labelCommand = next.label ? `\\label{${next.label}}` : ''

  // A label written inside the caption is part of the caption text.
  if (caption && label && label.from >= caption.from && label.to <= caption.to) {
    if (!captionChanged && !labelChanged) return []
    if (!captionChanged) return [{ ...label, insert: labelCommand }]
    const text = next.caption.replace(slice(label.from, label.to), () => labelCommand)
    return next.caption
      ? [replaceArgument(slice, caption, text)]
      : [{ ...caption, insert: labelCommand }]
  }

  const changes: SourceChange[] = []
  const indent = lineIndent(slice, figure)
  let missingCaption = ''
  if (captionChanged) {
    if (!caption) missingCaption = `\\caption{${next.caption}}`
    else if (next.caption) {
      changes.push(replaceArgument(slice, caption, next.caption))
    } else changes.push(removeCommand(slice, figure, caption))
  }
  if (missingCaption && label) {
    changes.push({
      from: label.from,
      to: label.from,
      insert: `${missingCaption}\n${indent}`,
    })
    missingCaption = ''
  }
  if (labelChanged && label) {
    changes.push(
      next.label
        ? replaceArgument(slice, label, next.label)
        : removeCommand(slice, figure, label)
    )
  }

  const missingLabel = labelChanged && !label ? labelCommand : ''
  if (missingLabel && caption && next.caption) {
    changes.push({
      from: caption.to,
      to: caption.to,
      insert: `\n${indent}${missingLabel}`,
    })
  } else if (missingCaption || missingLabel) {
    const position = endOfFigureContent(slice, figure)
    changes.push({
      from: position,
      to: position,
      insert: [missingCaption, missingLabel]
        .filter(Boolean)
        .map(command => `\n${indent}${command}`)
        .join(''),
    })
  }
  return changes
}

function replaceArgument(
  slice: SliceSource,
  command: Range,
  insert: string
): SourceChange {
  const argument = mandatoryArgument(slice(command.from, command.to))
  if (!argument) throw new Error('The figure contains an incomplete command.')
  return {
    from: command.from + argument.from,
    to: command.from + argument.to,
    insert,
  }
}

function argumentText(slice: SliceSource, command: Range | null): string {
  if (!command) return ''
  const source = slice(command.from, command.to)
  const argument = mandatoryArgument(source)
  return argument ? source.slice(argument.from, argument.to) : ''
}

/**
 * Finds the contents of the first braced argument after optional arguments.
 */
function mandatoryArgument(source: string): Range | null {
  let position = /^\\[A-Za-z]+\*?\s*/.exec(source)?.[0].length ?? 0
  if (source[position] === '[') {
    const end = closingPosition(source, position, ']')
    if (end < 0) return null
    position = end + 1
    while (/\s/.test(source[position] ?? '')) position += 1
  }
  if (source[position] !== '{') return null
  const end = closingPosition(source, position, '}')
  return end < 0 ? null : { from: position + 1, to: end }
}

/**
 * Finds the delimiter closing the group at `start`, skipping nested braces,
 * escaped characters and comments.
 */
function closingPosition(source: string, start: number, close: string): number {
  let depth = 0
  for (let index = start + 1; index < source.length; index += 1) {
    const character = source[index]
    if (character === '\\') index += 1
    else if (character === '%') {
      const newline = source.indexOf('\n', index)
      if (newline < 0) return -1
      index = newline
    } else if (depth === 0 && character === close) return index
    else if (character === '{') depth += 1
    else if (character === '}') depth -= 1
  }
  return -1
}

/** Removes a command together with its line when nothing else is on it. */
function removeCommand(
  slice: SliceSource,
  figure: FigureData,
  command: Range
): SourceChange {
  const before = /\n[ \t]*$/.exec(slice(figure.from, command.from))
  const after = /^[ \t]*(?=\n)/.exec(slice(command.to, figure.to))
  return before && after
    ? {
        from: command.from - before[0].length,
        to: command.to + after[0].length,
        insert: '',
      }
    : { ...command, insert: '' }
}

function lineIndent(slice: SliceSource, figure: FigureData): string {
  const before = slice(figure.from, figure.graphicsCommand.from)
  const line = before.slice(before.lastIndexOf('\n') + 1)
  return before.includes('\n') ? (/^[ \t]*/.exec(line)?.[0] ?? '') : '\t'
}

function endOfFigureContent(slice: SliceSource, figure: FigureData): number {
  const source = slice(figure.from, figure.to)
  const end = source.lastIndexOf('\\end')
  return figure.from + source.slice(0, end).trimEnd().length
}
