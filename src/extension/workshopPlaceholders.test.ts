import * as path from 'node:path'
import { describe, expect, it } from 'vitest'
import { createPlaceholderExpander } from './workshopPlaceholders'

const workspace = path.resolve('/project')
const slashes = (value: string) => value.split(path.sep).join('/')
const create = (outputDirectory = '%DIR%', auxiliaryDirectory = '%OUTDIR%') =>
  createPlaceholderExpander({
    rootFile: path.join(workspace, 'thesis', 'main.tex'),
    workspaceDirectory: workspace,
    workingDirectory: path.join(workspace, 'thesis'),
    temporaryDirectory: '/tmp',
    outputDirectory,
    auxiliaryDirectory,
  })

describe('LaTeX Workshop placeholders', () => {
  it('omits the extension unless it is requested', () => {
    const expand = create()
    const document = `${slashes(workspace)}/thesis/main`
    expect(expand('%DOCFILE%')).toBe('main')
    expect(expand('%DOCFILE_EXT%')).toBe('main.tex')
    expect(expand('%DOC%')).toBe(document)
    expect(expand('%DOC_EXT%')).toBe(`${document}.tex`)
    expect(expand('%RELATIVE_DOC% %RELATIVE_CWD_DOC%')).toBe('thesis/main main')
  })

  it('expands output directories and leaves unknown placeholders', () => {
    const expand = create('%DIR%/build')
    const output = `${slashes(workspace)}/thesis/build`
    expect(expand('-outdir=%OUTDIR% -auxdir=%AUXDIR%')).toBe(
      `-outdir=${output} -auxdir=${output}`
    )
    expect(expand('%UNKNOWN% 100%')).toBe('%UNKNOWN% 100%')
  })
})
