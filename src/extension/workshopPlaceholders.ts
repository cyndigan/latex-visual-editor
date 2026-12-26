import * as path from 'node:path'

type PlaceholderOptions = {
  rootFile: string
  workspaceDirectory: string
  workingDirectory: string
  temporaryDirectory: string
  outputDirectory: string
  auxiliaryDirectory: string
}

/**
 * Creates a function that expands placeholders in LaTeX Workshop tools and
 * directories with the same values as LaTeX Workshop.
 */
export function createPlaceholderExpander(
  options: PlaceholderOptions
): (value: string) => string {
  const slashes = (value: string) => value.split(path.sep).join('/')
  const { rootFile } = options
  const directory = path.dirname(rootFile)
  const { name, base } = path.parse(rootFile)
  const documentPath = path.join(directory, name)
  const relative = (from: string, to: string) => slashes(path.relative(from, to))

  const values = new Map([
    ['%DOC%', slashes(documentPath)],
    ['%DOC_W32%', documentPath],
    ['%DOC_EXT%', slashes(rootFile)],
    ['%DOC_EXT_W32%', rootFile],
    ['%DOCFILE%', name],
    ['%DOCFILE_EXT%', base],
    ['%DIR%', slashes(directory)],
    ['%DIR_W32%', directory],
    ['%TMPDIR%', options.temporaryDirectory],
    ['%WORKSPACE_FOLDER%', slashes(options.workspaceDirectory)],
    ['%RELATIVE_DIR%', relative(options.workspaceDirectory, directory)],
    ['%RELATIVE_DOC%', relative(options.workspaceDirectory, documentPath)],
    ['%RELATIVE_CWD_DIR%', relative(options.workingDirectory, directory)],
    ['%RELATIVE_CWD_DOC%', relative(options.workingDirectory, documentPath)],
  ])
  const expand = (value: string) =>
    value.replace(/%[A-Z0-9_]+%/g, token => values.get(token) ?? token)

  const output = path.normalize(expand(options.outputDirectory))
  values.set('%OUTDIR%', slashes(output))
  values.set('%OUTDIR_W32%', output)
  values.set(
    '%AUXDIR%',
    slashes(path.normalize(expand(options.auxiliaryDirectory)))
  )
  return expand
}
