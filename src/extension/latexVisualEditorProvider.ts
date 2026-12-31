import * as crypto from 'node:crypto'
import { cacheBustAssetUri } from './webviewAssets'
import * as path from 'node:path'
import * as vscode from 'vscode'
import type {
  EditorConfiguration,
  HostToWebviewMessage,
  WebviewToHostMessage,
} from '../shared/messages'
import {
  describeReference,
  findReferenceTarget,
  type ReferenceKind,
} from '../shared/references'
import {
  getActiveVisualEditor,
  getActiveVisualEditorDocument,
  setActiveVisualEditor,
  setVisualEditorFocus,
} from './activeVisualEditor'
import { ImageFileService } from './imageFiles'
import {
  getStoredEditorSelection,
  storeEditorSelection,
} from './editorSelections'
import {
  getStoredViewState,
  storeViewState,
} from './editorViewState'
import { autoBuildWithLatexWorkshop } from './latexWorkshop'
import { getThemeTokenColors } from './themeTokenColors'
import { WebviewEditQueue, type EditableDocument } from './webviewEdits'
import { WorkspaceMetadataIndex } from './workspaceMetadata'

export const VISUAL_EDITOR_VIEW_TYPE = 'latexVisualEditor.editor'
const MAX_LISTING_PREVIEW_BYTES = 256 * 1024

/**
 * Hosts the Overleaf-derived editor and synchronizes it with a TextDocument.
 */
export class LatexVisualEditorProvider implements vscode.CustomTextEditorProvider {
  private readonly metadataIndexes = new Map<string, WorkspaceMetadataIndex>()
  private readonly panels = new Set<vscode.WebviewPanel>()
  private readonly panelDocuments = new Map<
    vscode.WebviewPanel,
    vscode.TextDocument
  >()
  private readonly tableSelections = new Map<vscode.WebviewPanel, string>()
  private readonly pendingStateSnapshots = new Map<string, () => void>()
  private readonly pendingAutoBuildSaves = new Map<string, NodeJS.Timeout>()
  private readonly sourceEditorSwitches = new Set<string>()

  constructor(private readonly context: vscode.ExtensionContext) {}

  /**
   * Registers the custom editor provider.
   */
  static register(
    context: vscode.ExtensionContext,
    provider = new LatexVisualEditorProvider(context)
  ): vscode.Disposable {
    const registration = vscode.window.registerCustomEditorProvider(
      VISUAL_EDITOR_VIEW_TYPE,
      provider,
      {
        webviewOptions: { retainContextWhenHidden: false },
        supportsMultipleEditorsPerDocument: true,
      }
    )
    return vscode.Disposable.from(registration, provider)
  }

  /**
   * Configures one visual editor and its document synchronization.
   */
  async resolveCustomTextEditor(
    document: vscode.TextDocument,
    panel: vscode.WebviewPanel
  ): Promise<void> {
    // Explorer opens should preserve Explorer focus. Explicit source-to-visual
    // switches instead focus the newly created visual editor.
    const focusEditor = this.sourceEditorSwitches.delete(
      document.uri.toString()
    )
    const workspaceFolder = vscode.workspace.getWorkspaceFolder(document.uri)
    const metadataIndex = this.getMetadataIndex(workspaceFolder)
    const imageFiles = new ImageFileService(document, workspaceFolder)

    panel.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        this.context.extensionUri,
        imageFiles.resourceRoot,
      ],
    }
    panel.webview.html = this.createWebviewHtml(panel.webview)
    this.panels.add(panel)
    this.panelDocuments.set(panel, document)

    const post = (message: HostToWebviewMessage) => panel.webview.postMessage(message)
    const edits = new WebviewEditQueue(
      createEditableDocument(document),
      message => void post(message)
    )
    const currentMetadata = async () =>
      metadataIndex.relativeTo(await imageFiles.rootDirectory())
    const initialize = async () => {
      const metadata = await currentMetadata()
      return post({
        type: 'initialize',
        text: normalizeForWebview(document.getText()),
        version: document.version,
        documentUri: document.uri.toString(),
        metadata,
        configuration: this.configuration,
        syntaxColors: getThemeTokenColors(),
        focusEditor,
        selection: mapSelectionToWebview(
          document.getText(),
          getStoredEditorSelection(document.uri)
        ),
        viewState: mapViewStateToWebview(
          document.getText(),
          getStoredViewState(this.context, document.uri)
        ),
      })
    }

    const documentListener = vscode.workspace.onDidChangeTextDocument(event => {
      if (event.document.uri.toString() !== document.uri.toString()) return
      edits.documentChanged()
    })

    const resourceWatcher = watchResources(workspaceFolder, imageFiles, paths =>
      void post({ type: 'resourcesChanged', paths })
    )
    const metadataListener = metadataIndex.onDidChange(async () => {
      await post({ type: 'metadataChanged', metadata: await currentMetadata() })
    })
    const configurationListener =
      vscode.workspace.onDidChangeConfiguration(event => {
        if (
          event.affectsConfiguration(
            'latexVisualEditor.useOverleafKeybindings'
          )
        ) {
          void post({
            type: 'overleafKeybindingsChanged',
            enabled: this.configuration.useOverleafKeybindings,
          })
        }
        if (event.affectsConfiguration('workbench.colorTheme')) {
          void post({ type: 'syntaxColorsChanged', syntaxColors: getThemeTokenColors() })
        }
      })

    void metadataIndex.refresh().catch(error => {
      console.error('Failed to refresh LaTeX visual editor metadata', error)
    })

    const messageListener = panel.webview.onDidReceiveMessage(
      async (message: WebviewToHostMessage) => {
        switch (message.type) {
          case 'ready':
            await initialize()
            break
          case 'focusChanged':
            setVisualEditorFocus(panel, message.focused)
            break
          case 'edit':
            if (await edits.enqueue(message)) this.scheduleAutoBuildSave(document)
            break
          case 'undo':
          case 'redo':
            if (panel.active) {
              await vscode.commands.executeCommand(message.type)
            }
            break
          case 'selectionChanged':
            storeEditorSelection(document.uri, {
              anchor: webviewOffsetToHost(document.getText(), message.anchor),
              head: webviewOffsetToHost(document.getText(), message.head),
            })
            break
          case 'tableSelectionChanged':
            if (message.text === undefined) {
              this.tableSelections.delete(panel)
            } else {
              this.tableSelections.set(panel, message.text)
            }
            break
          case 'viewStateChanged':
            await storeViewState(
              this.context,
              document.uri,
              {
                anchor: webviewOffsetToHost(document.getText(), message.anchor),
                visualScrollTop: message.visualScrollTop,
                source: message.source,
              }
            )
            break
          case 'stateSnapshot':
            storeEditorSelection(document.uri, {
              anchor: webviewOffsetToHost(
                document.getText(),
                message.selection.anchor
              ),
              head: webviewOffsetToHost(
                document.getText(),
                message.selection.head
              ),
            })
            await storeViewState(this.context, document.uri, {
              ...message.viewState,
              anchor: webviewOffsetToHost(
                document.getText(),
                message.viewState.anchor
              ),
            })
            this.pendingStateSnapshots.get(message.requestId)?.()
            this.pendingStateSnapshots.delete(message.requestId)
            break
          case 'resolveResource':
            await this.resolveResource(panel.webview, imageFiles, message)
            break
          case 'describeReference': {
            const found = await findReference(
              metadataIndex,
              message.kind,
              message.key
            )
            await post({
              type: 'referenceDescribed',
              requestId: message.requestId,
              preview:
                found &&
                describeReference(
                  found.document.getText(),
                  message.kind,
                  found.target
                ),
            })
            break
          }
          case 'openReference':
            await this.openReference(metadataIndex, message.kind, message.key)
            break
          case 'insertImage':
          case 'insertImageUri':
            await this.insertImage(panel.webview, imageFiles, message)
            break
          case 'showError':
            void vscode.window.showErrorMessage(message.message)
            break
          case 'requestColumnWidth': {
            const value = await vscode.window.showInputBox({
              title: 'Column Width',
              value: message.value,
              prompt:
                'A percentage of the line width (40%), a length (3cm) or any LaTeX length. Text wrapping requires \\usepackage{array}.',
            })
            if (value?.trim()) {
              void post({
                type: 'command',
                command: 'tableAction',
                action: 'set-width',
                value,
              })
            }
            break
          }
        }
      }
    )

    const visibilityListener = panel.onDidChangeViewState(event => {
      if (event.webviewPanel.active) {
        setActiveVisualEditor(panel, document)
      } else if (getActiveVisualEditor() === panel) {
        setActiveVisualEditor(undefined)
      }
    })

    if (panel.active) setActiveVisualEditor(panel, document)
    panel.onDidDispose(() => {
      this.panels.delete(panel)
      this.panelDocuments.delete(panel)
      this.tableSelections.delete(panel)
      documentListener.dispose()
      resourceWatcher.dispose()
      metadataListener.dispose()
      configurationListener.dispose()
      messageListener.dispose()
      visibilityListener.dispose()
      setVisualEditorFocus(panel, false)
      if (getActiveVisualEditor() === panel) setActiveVisualEditor(undefined)
    })
  }

  /**
   * Returns tab-separated text for the active visual table selection.
   */
  getActiveTableSelectionText(): string | undefined {
    const panel = getActiveVisualEditor()
    return panel ? this.tableSelections.get(panel) : undefined
  }

  /** Keeps focus in the editor for an explicit source-to-visual switch. */
  markSourceEditorSwitch(uri: vscode.Uri): void {
    this.sourceEditorSwitches.add(uri.toString())
  }

  /**
   * Returns the existing visual panel for a document, if one is open.
   */
  getPanel(uri: vscode.Uri): vscode.WebviewPanel | undefined {
    for (const [panel, document] of this.panelDocuments) {
      if (
        document.uri.toString() === uri.toString() ||
        (document.uri.scheme === 'file' &&
          uri.scheme === 'file' &&
          (process.platform === 'win32'
            ? document.uri.fsPath.toLowerCase() === uri.fsPath.toLowerCase()
            : document.uri.fsPath === uri.fsPath))
      ) {
        return panel
      }
    }
    return undefined
  }

  /**
   * Focuses an existing visual editor and reveals a host-document selection.
   */
  async revealSelection(
    uri: vscode.Uri,
    selection: { anchor: number; head: number }
  ): Promise<boolean> {
    const panel = this.getPanel(uri)
    if (!panel) return false
    const document = this.panelDocuments.get(panel)
    if (!document) return false

    storeEditorSelection(uri, selection)
    panel.reveal(panel.viewColumn, false)
    await panel.webview.postMessage({
      type: 'command',
      command: 'revealSelection',
      selection: mapSelectionToWebview(document.getText(), selection),
    } satisfies HostToWebviewMessage)
    return true
  }

  /** Opens the file that defines a label or citation at its definition. */
  private async openReference(
    index: WorkspaceMetadataIndex,
    kind: ReferenceKind,
    key: string
  ): Promise<void> {
    const found = await findReference(index, kind, key)
    if (!found) {
      void vscode.window.showInformationMessage(
        `Could not find the ${kind} "${key}" in this workspace.`
      )
      return
    }
    const { document, target } = found
    const { uri } = document
    if (!uri.path.toLowerCase().endsWith('.tex')) {
      const position = document.positionAt(target.from)
      await vscode.window.showTextDocument(document, {
        selection: new vscode.Range(position, position),
      })
      return
    }

    const selection = { anchor: target.from, head: target.from }
    if (await this.revealSelection(uri, selection)) return
    storeEditorSelection(uri, selection)
    await storeViewState(this.context, uri, {
      anchor: target.from,
      source: 'source',
    })
    this.markSourceEditorSwitch(uri)
    await vscode.commands.executeCommand(
      'vscode.openWith',
      uri,
      VISUAL_EDITOR_VIEW_TYPE
    )
  }

  /** Flushes selection and viewport state from the active webview. */
  async syncActiveEditorState(uri: vscode.Uri): Promise<void> {
    const panel = getActiveVisualEditor()
    const document = getActiveVisualEditorDocument()
    if (!panel || document?.uri.toString() !== uri.toString()) return

    const requestId = crypto.randomUUID()
    await new Promise<void>(resolve => {
      const timeout = setTimeout(() => {
        this.pendingStateSnapshots.delete(requestId)
        resolve()
      }, 1000)
      this.pendingStateSnapshots.set(requestId, () => {
        clearTimeout(timeout)
        resolve()
      })
      void panel.webview.postMessage({
        type: 'command',
        command: 'syncState',
        requestId,
      } satisfies HostToWebviewMessage)
    })
  }

  /**
   * Reloads open webviews from the current dist/webview.js and dist/webview.css.
   */
  refreshWebviews(): number {
    for (const panel of this.panels) {
      panel.webview.html = this.createWebviewHtml(panel.webview)
    }
    return this.panels.size
  }

  /**
   * Releases cached workspace metadata indexes.
   */
  dispose(): void {
    this.pendingAutoBuildSaves.forEach(clearTimeout)
    this.pendingAutoBuildSaves.clear()
    this.metadataIndexes.forEach(index => index.dispose())
    this.metadataIndexes.clear()
  }

  /**
   * Returns current extension settings sent to the webview.
   */
  private get configuration(): EditorConfiguration {
    const configuration = vscode.workspace.getConfiguration('latexVisualEditor')
    return {
      assetsDirectory: configuration.get<string>('assetsDirectory', 'assets'),
      maxImagePreviewBytes: configuration.get<number>(
        'maxImagePreviewBytes',
        20 * 1024 * 1024
      ),
      useOverleafKeybindings: configuration.get<boolean>(
        'useOverleafKeybindings',
        true
      ),
    }
  }

  /**
   * Persists visual edits after an idle period so LaTeX Workshop receives the
   * same save/file-change event it uses to auto-build source-editor changes.
   */
  private scheduleAutoBuildSave(document: vscode.TextDocument): void {
    const configuration = vscode.workspace.getConfiguration(
      'latex-workshop',
      document.uri
    )
    if (configuration.get<string>('latex.autoBuild.run', 'never') === 'never') {
      return
    }
    const key = document.uri.toString()
    const pending = this.pendingAutoBuildSaves.get(key)
    if (pending) clearTimeout(pending)

    const interval = configuration.get<number>('latex.autoBuild.interval', 1000)
    const delay = Math.max(300, interval)
    this.pendingAutoBuildSaves.set(
      key,
      setTimeout(() => {
        this.pendingAutoBuildSaves.delete(key)
        if (!document.isDirty) return
        void document.save().then(async saved => {
          if (!saved) {
            console.error(
              `Could not save ${document.fileName} for LaTeX Workshop auto-build.`
            )
            return
          }
          try {
            await autoBuildWithLatexWorkshop(document)
          } catch (error) {
            console.error('LaTeX Workshop visual auto-build failed.', error)
          }
        })
      }, delay)
    )
  }

  /**
   * Resolves a workspace image path into a webview-safe URI.
   */
  private async resolveResource(
    webview: vscode.Webview,
    imageFiles: ImageFileService,
    message: Extract<WebviewToHostMessage, { type: 'resolveResource' }>
  ): Promise<void> {
    const uri = await imageFiles.resolve(message.path)
    if (!uri) {
      await webview.postMessage({
        type: 'resourceResolved',
        requestId: message.requestId,
        path: message.path,
        error: 'Image not found',
      } satisfies HostToWebviewMessage)
      return
    }

    const stat = await vscode.workspace.fs.stat(uri)
    if (
      stat.size > this.configuration.maxImagePreviewBytes
    ) {
      await webview.postMessage({
        type: 'resourceResolved',
        requestId: message.requestId,
        path: message.path,
        error: 'Image exceeds the configured preview size',
      } satisfies HostToWebviewMessage)
      return
    }

    let text: string | undefined
    if (stat.size <= MAX_LISTING_PREVIEW_BYTES) {
      const bytes = await vscode.workspace.fs.readFile(uri)
      if (looksLikeText(bytes)) {
        text = new TextDecoder().decode(bytes)
      }
    }

    await webview.postMessage({
      type: 'resourceResolved',
      requestId: message.requestId,
      path: message.path,
      // Changes with the file, so that the webview does not reuse old contents.
      url: `${webview.asWebviewUri(uri)}?v=${stat.mtime}-${stat.size}`,
      extension: path.extname(uri.fsPath).slice(1),
      text,
    } satisfies HostToWebviewMessage)
  }

  /**
   * Stores or locates an image and returns a document-relative path.
   */
  private async insertImage(
    webview: vscode.Webview,
    imageFiles: ImageFileService,
    message: Extract<
      WebviewToHostMessage,
      { type: 'insertImage' | 'insertImageUri' }
    >
  ): Promise<void> {
    try {
      const relativePath = message.type === 'insertImageUri'
        ? await imageFiles.insertUri(vscode.Uri.parse(message.uri, true))
        : await imageFiles.insert(message.name, Uint8Array.from(message.bytes))
      await webview.postMessage({
        type: 'imageInserted',
        requestId: message.requestId,
        path: relativePath,
      } satisfies HostToWebviewMessage)
    } catch (error) {
      await webview.postMessage({
        type: 'imageInserted',
        requestId: message.requestId,
        error: error instanceof Error ? error.message : String(error),
      } satisfies HostToWebviewMessage)
    }
  }

  /**
   * Returns the shared metadata index for a workspace folder.
   */
  private getMetadataIndex(
    workspaceFolder: vscode.WorkspaceFolder | undefined
  ): WorkspaceMetadataIndex {
    const key = workspaceFolder?.uri.toString() ?? 'no-workspace'
    let index = this.metadataIndexes.get(key)
    if (!index) {
      index = new WorkspaceMetadataIndex(workspaceFolder)
      this.metadataIndexes.set(key, index)
    }
    return index
  }

  /**
   * Creates a CSP-restricted webview document.
   */
  private createWebviewHtml(webview: vscode.Webview): string {
    const cacheKey = crypto.randomUUID()
    const scriptUri = cacheBustAssetUri(webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview.js')
    ).toString(), cacheKey)
    const styleUri = cacheBustAssetUri(webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview.css')
    ).toString(), cacheKey)
    const mathJaxUri = webview.asWebviewUri(
      vscode.Uri.joinPath(
        this.context.extensionUri,
        'dist',
        'mathjax',
        'tex-svg.js'
      )
    )
    const pdfWorkerUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'pdf.worker.mjs')
    )
    const nonce = crypto.randomBytes(16).toString('hex')

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data: blob:; connect-src ${webview.cspSource}; font-src ${webview.cspSource}; style-src ${webview.cspSource} 'unsafe-inline'; script-src ${webview.cspSource} blob: 'nonce-${nonce}'; worker-src blob:; child-src blob:;">
  <link rel="stylesheet" href="${styleUri}">
  <title>LaTeX Visual Editor</title>
</head>
<body>
  <div id="toolbar"></div>
  <div id="editor"></div>
  <meta name="latex-visual-editor-mathjax" content="${escapeHtmlAttribute(mathJaxUri.toString())}">
  <meta name="latex-visual-editor-pdf-worker" content="${escapeHtmlAttribute(pdfWorkerUri.toString())}">
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`
  }
}

async function findReference(
  index: WorkspaceMetadataIndex,
  kind: ReferenceKind,
  key: string
) {
  const uri = index.findReference(kind, key)
  if (!uri) return null
  try {
    // Includes unsaved changes.
    const document = await vscode.workspace.openTextDocument(uri)
    const target = findReferenceTarget(document.getText(), kind, key)
    return target && { document, target }
  } catch {
    return null
  }
}

/**
 * Reports previewed files that are created, changed or deleted.
 */
function watchResources(
  workspaceFolder: vscode.WorkspaceFolder | undefined,
  imageFiles: ImageFileService,
  onChange: (paths: string[]) => void
): vscode.Disposable {
  // Without a workspace, avoid watching everything below the file's directory.
  const watcher = vscode.workspace.createFileSystemWatcher(
    new vscode.RelativePattern(
      imageFiles.resourceRoot,
      workspaceFolder ? '**/*' : '*'
    )
  )
  const changed = new Set<string>()
  let timer: NodeJS.Timeout | undefined
  const schedule = (uri: vscode.Uri) => {
    const paths = imageFiles.pathsAffectedBy(uri)
    if (!paths.length) return
    paths.forEach(graphicsPath => changed.add(graphicsPath))
    if (timer) clearTimeout(timer)
    // Programs often write a file in several steps.
    timer = setTimeout(() => {
      onChange([...changed])
      changed.clear()
    }, 200)
  }
  watcher.onDidCreate(schedule)
  watcher.onDidChange(schedule)
  watcher.onDidDelete(schedule)
  return new vscode.Disposable(() => {
    if (timer) clearTimeout(timer)
    watcher.dispose()
  })
}

/**
 * Exposes a document with the line endings and offsets used by the webview.
 */
function createEditableDocument(
  document: vscode.TextDocument
): EditableDocument {
  return {
    get version() {
      return document.version
    },
    getText: () => normalizeForWebview(document.getText()),
    replace(from, to, insert) {
      const text = document.getText()
      const edit = new vscode.WorkspaceEdit()
      edit.replace(
        document.uri,
        new vscode.Range(
          document.positionAt(webviewOffsetToHost(text, from)),
          document.positionAt(webviewOffsetToHost(text, to))
        ),
        document.eol === vscode.EndOfLine.CRLF
          ? insert.replaceAll('\n', '\r\n')
          : insert
      )
      return vscode.workspace.applyEdit(edit)
    },
  }
}

function normalizeForWebview(text: string): string {
  return text.replace(/\r\n?/g, '\n')
}

function hostOffsetToWebview(text: string, offset: number): number {
  return offset - (text.slice(0, offset).match(/\r(?=\n)/g)?.length ?? 0)
}

function webviewOffsetToHost(text: string, offset: number): number {
  let host = 0
  let webview = 0
  while (host < text.length && webview < offset) {
    if (text[host] === '\r' && text[host + 1] === '\n') host += 1
    host += 1
    webview += 1
  }
  return host
}

function mapSelectionToWebview(
  text: string,
  selection: { anchor: number; head: number } | undefined
): { anchor: number; head: number } | undefined {
  return selection && {
    anchor: hostOffsetToWebview(text, selection.anchor),
    head: hostOffsetToWebview(text, selection.head),
  }
}

function mapViewStateToWebview(
  text: string,
  state: ReturnType<typeof getStoredViewState>
): ReturnType<typeof getStoredViewState> {
  return state && {
    ...state,
    anchor: hostOffsetToWebview(text, state.anchor),
  }
}

function looksLikeText(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return true
  const sampleLength = Math.min(bytes.length, 4096)
  let suspicious = 0

  for (let index = 0; index < sampleLength; index += 1) {
    const byte = bytes[index]
    if (byte === 0) return false
    if (
      byte < 7 ||
      (byte > 13 && byte < 32)
    ) {
      suspicious += 1
    }
  }

  return suspicious / sampleLength < 0.02
}

function escapeHtmlAttribute(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}
