import * as path from 'node:path'

/**
 * Checks whether LaTeX source can be compiled on its own.
 */
export function isRootDocument(text: string): boolean {
  return /\\documentclass\b|\\begin\s*\{document\}/.test(withoutComments(text))
}

/**
 * Finds the main file that directly or indirectly includes a LaTeX file.
 *
 * @param files LaTeX source keyed by absolute path.
 */
export function findIncludingRoot(
  files: ReadonlyMap<string, string>,
  target: string
): string | undefined {
  const sources = new Map(
    [...files].map(([file, text]) => [pathKey(file), { file, text }])
  )
  const targetKey = pathKey(target)
  const includes = (root: string): boolean => {
    const visited = new Set<string>()
    const pending = [root]
    while (pending.length) {
      const key = pathKey(pending.pop()!)
      if (key === targetKey) return true
      const source = sources.get(key)
      if (!source || visited.has(key)) continue
      visited.add(key)
      pending.push(...includedPaths(source.text, source.file, root))
    }
    return false
  }

  const distance = (file: string) =>
    path.relative(path.dirname(target), path.dirname(file)).length
  return [...files]
    .filter(([file, text]) => pathKey(file) !== targetKey && isRootDocument(text))
    .map(([file]) => file)
    .sort((a, b) => distance(a) - distance(b) || a.localeCompare(b))
    .find(includes)
}

/** Compares paths as the file system does. */
export function isSamePath(a: string, b: string): boolean {
  return pathKey(a) === pathKey(b)
}

/**
 * Lists candidate paths, because LaTeX resolves them from the main file's
 * directory while some packages resolve them from the including file.
 */
function includedPaths(text: string, file: string, root: string): string[] {
  const names = [
    ...withoutComments(text).matchAll(
      /\\(?:input|include|subfile|subfileinclude)\s*\{([^}]+)\}|\\(?:sub)?(?:import|includefrom|inputfrom)\s*\{([^}]*)\}\s*\{([^}]+)\}/g
    ),
  ].map(match => match[1]?.trim() ?? path.join(match[2].trim(), match[3].trim()))
  return names.flatMap(name =>
    [root, file].flatMap(base => {
      const candidate = path.resolve(path.dirname(base), name)
      return [candidate, `${candidate}.tex`]
    })
  )
}

function withoutComments(text: string): string {
  return text.replace(/(^|[^\\])((?:\\\\)*)%.*$/gm, '$1$2')
}

function pathKey(file: string): string {
  const resolved = path.resolve(file)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}
