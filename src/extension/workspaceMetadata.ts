import * as path from 'node:path'
import * as vscode from 'vscode'
import type { WorkspaceMetadata } from '../shared/messages'
import type { ReferenceKind } from '../shared/references'
import { extractWorkspaceMetadata } from '../shared/workspaceMetadataParser'

const EMPTY_METADATA: WorkspaceMetadata = {
  labels: [],
  citationKeys: [],
  includes: [],
  bibliographies: [],
  graphics: [],
  packages: [],
  commands: [],
  environments: [],
}
const MAX_INDEXED_FILES = 2_000
const MAX_INDEXED_FILE_BYTES = 2 * 1024 * 1024

/**
 * Indexes LaTeX and BibTeX symbols used by the visual editor.
 */
export class WorkspaceMetadataIndex implements vscode.Disposable {
  private readonly emitter = new vscode.EventEmitter<WorkspaceMetadata>()
  private readonly watchers: vscode.FileSystemWatcher[] = []
  private metadata: WorkspaceMetadata = EMPTY_METADATA
  private bibliographyUris: vscode.Uri[] = []
  private readonly referenceUris = new Map<string, vscode.Uri>()
  private refreshTimer: NodeJS.Timeout | undefined

  readonly onDidChange = this.emitter.event

  constructor(private readonly workspaceFolder: vscode.WorkspaceFolder | undefined) {
    if (!workspaceFolder) return

    for (const glob of ['**/*.tex', '**/*.bib']) {
      const watcher = vscode.workspace.createFileSystemWatcher(
        new vscode.RelativePattern(workspaceFolder, glob)
      )
      watcher.onDidCreate(() => this.scheduleRefresh())
      watcher.onDidChange(() => this.scheduleRefresh())
      watcher.onDidDelete(() => this.scheduleRefresh())
      this.watchers.push(watcher)
    }
  }

  /**
   * Returns metadata with bibliography paths relative to a directory.
   */
  relativeTo(directory: vscode.Uri): WorkspaceMetadata {
    return {
      ...this.metadata,
      bibliographies: this.bibliographyUris
        .map(uri => path.relative(directory.fsPath, uri.fsPath))
        .map(file => file.split(path.sep).join('/'))
        .sort((a, b) => a.localeCompare(b)),
    }
  }

  /** Returns the file that defines a label or citation key. */
  findReference(kind: ReferenceKind, key: string): vscode.Uri | undefined {
    return this.referenceUris.get(`${kind}:${key}`)
  }

  /**
   * Rebuilds the metadata index from workspace LaTeX and BibTeX files.
   */
  async refresh(): Promise<WorkspaceMetadata> {
    if (!this.workspaceFolder) {
      this.metadata = EMPTY_METADATA
      return this.metadata
    }

    const root = this.workspaceFolder.uri
    const [texFiles, bibFiles] = await Promise.all([
      vscode.workspace.findFiles(
        new vscode.RelativePattern(root, '**/*.tex'),
        '**/{node_modules,.git,dist}/**'
      ),
      vscode.workspace.findFiles(
        new vscode.RelativePattern(root, '**/*.bib'),
        '**/{node_modules,.git,dist}/**'
      ),
    ])

    const selectedTexFiles = texFiles.slice(0, MAX_INDEXED_FILES)
    const selectedBibFiles = bibFiles.slice(
      0,
      Math.max(0, MAX_INDEXED_FILES - selectedTexFiles.length)
    )
    this.bibliographyUris = selectedBibFiles
    const texContents = await readWorkspaceFiles(selectedTexFiles)
    const bibContents = await readWorkspaceFiles(selectedBibFiles)

    this.metadata = extractWorkspaceMetadata(
      texContents.map(({ text }) => text),
      bibContents.map(({ text }) => text)
    )
    this.indexReferences(texContents, bibContents)
    this.emitter.fire(this.metadata)
    return this.metadata
  }

  /**
   * Releases file watchers and pending refresh work.
   */
  dispose(): void {
    if (this.refreshTimer) clearTimeout(this.refreshTimer)
    this.watchers.forEach(watcher => watcher.dispose())
    this.emitter.dispose()
  }

  private indexReferences(
    texContents: WorkspaceFile[],
    bibContents: WorkspaceFile[]
  ): void {
    this.referenceUris.clear()
    const add = (kind: ReferenceKind, key: string, uri: vscode.Uri) => {
      const id = `${kind}:${key}`
      if (!this.referenceUris.has(id)) this.referenceUris.set(id, uri)
    }
    for (const { uri, text } of bibContents) {
      const { citationKeys } = extractWorkspaceMetadata([], [text])
      citationKeys.forEach(key => add('citation', key, uri))
    }
    for (const { uri, text } of texContents) {
      extractWorkspaceMetadata([text], []).labels.forEach(label =>
        add('label', label, uri)
      )
      for (const match of text.matchAll(
        /\\bibitem(?:\[[^\]]*\])?\s*\{([^}]+)\}/g
      )) {
        add('citation', match[1].trim(), uri)
      }
    }
  }

  /**
   * Coalesces rapid workspace changes into one metadata refresh.
   */
  private scheduleRefresh(): void {
    if (this.refreshTimer) clearTimeout(this.refreshTimer)
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = undefined
      void this.refresh()
    }, 200)
  }
}

type WorkspaceFile = { uri: vscode.Uri; text: string }

async function readWorkspaceFiles(
  uris: vscode.Uri[]
): Promise<WorkspaceFile[]> {
  const contents: WorkspaceFile[] = []
  for (const uri of uris) {
    try {
      const stat = await vscode.workspace.fs.stat(uri)
      if (stat.size > MAX_INDEXED_FILE_BYTES) continue
      const bytes = await vscode.workspace.fs.readFile(uri)
      contents.push({ uri, text: new TextDecoder().decode(bytes) })
    } catch {
      // Files can disappear while a workspace refresh is in progress.
    }
  }
  return contents
}
