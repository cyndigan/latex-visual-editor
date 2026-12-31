export const ABSOLUTE_SIZE_REGEX = /[pbm]\{\s*(\d*[.]?\d+)\s*(mm|cm|pt|in)\s*\}/

export const RELATIVE_SIZE_REGEX =
  /[pbm]\{\s*(\d*[.]?\d+)\s*\\(linewidth|textwidth|columnwidth)\s*\}/

export type AbsoluteWidthUnits = 'mm' | 'cm' | 'in' | 'pt'
export type RelativeWidthCommand = 'linewidth' | 'textwidth' | 'columnwidth'
export type WidthUnit = AbsoluteWidthUnits | '%' | 'custom'

type PercentageWidth = {
  unit: '%'
  width: number
  command?: RelativeWidthCommand
}

type CustomWidth = {
  unit: 'custom'
  width: string
}

type AbsoluteWidth = {
  unit: Exclude<WidthUnit, '%' | 'custom'>
  width: number
}

export type WidthSelection = PercentageWidth | CustomWidth | AbsoluteWidth

/** Reads a typed width. A number without a unit is a percentage. */
export function parseColumnWidth(text: string): WidthSelection {
  const match = /^\s*(\d*\.?\d+)\s*(%|mm|cm|in|pt)?\s*$/.exec(text)
  if (!match) return { unit: 'custom', width: text.trim() }
  const unit = (match[2] ?? '%') as '%' | AbsoluteWidthUnits
  return { unit, width: Number(match[1]) }
}

export function formatColumnWidth(size: WidthSelection): string {
  return size.unit === 'custom' ? size.width : `${size.width}${size.unit}`
}
