import type { ReferenceKind, ReferencePreview } from './references'

export type WorkspaceMetadata = {
  labels: string[]
  citationKeys: string[]
  includes: string[]
  /** Bibliography files relative to the main LaTeX file. */
  bibliographies: string[]
  graphics: string[]
  packages: string[]
  commands: string[]
  environments: string[]
}

export type EditorConfiguration = {
  assetsDirectory: string
  maxImagePreviewBytes: number
  useOverleafKeybindings: boolean
}

export type HostToWebviewMessage =
  | {
      type: 'initialize'
      text: string
      version: number
      documentUri: string
      metadata: WorkspaceMetadata
      configuration: EditorConfiguration
      syntaxColors: Record<string, string>
      focusEditor?: boolean
      selection?: { anchor: number; head: number }
      viewState?: {
        anchor: number
        visualScrollTop?: number
        source: 'source' | 'visual'
      }
    }
  | {
      type: 'documentChanged'
      text: string
      version: number
      /** The webview edit that caused this change, if any. */
      editId?: number
    }
  | { type: 'editRejected'; editId: number }
  | { type: 'metadataChanged'; metadata: WorkspaceMetadata }
  | { type: 'overleafKeybindingsChanged'; enabled: boolean }
  | { type: 'syntaxColorsChanged'; syntaxColors: Record<string, string> }
  | {
      type: 'command'
      command:
        | 'insertFigure'
        | 'insertTable'
        | 'fold'
        | 'unfold'
        | 'toggleFold'
        | 'foldRecursively'
        | 'unfoldRecursively'
        | 'toggleFoldRecursively'
        | 'foldAll'
        | 'unfoldAll'
        | 'foldAllBlockComments'
        | 'foldAllMarkerRegions'
        | 'unfoldAllMarkerRegions'
        | 'foldAllExcept'
        | 'unfoldAllExcept'
        | 'foldLevel1'
        | 'foldLevel2'
        | 'foldLevel3'
        | 'foldLevel4'
        | 'foldLevel5'
        | 'foldLevel6'
        | 'foldLevel7'
        | 'createFoldingRangeFromSelection'
        | 'removeManualFoldingRanges'
        | 'syncState'
        | 'revealSelection'
        | 'tableAction'
        | 'setHeading'
      /** The table menu item or heading level that was picked. */
      action?: string
      /** What was typed for the action. */
      value?: string
      requestId?: string
      selection?: { anchor: number; head: number }
    }
  | {
      type: 'resourceResolved'
      requestId: string
      path: string
      url?: string
      extension?: string
      text?: string
      error?: string
    }
  | { type: 'resourcesChanged'; paths: string[] }
  | {
      type: 'referenceDescribed'
      requestId: string
      preview: ReferencePreview | null
    }
  | {
      type: 'imageInserted'
      requestId: string
      path?: string
      error?: string
    }

export type WebviewToHostMessage =
  | { type: 'ready' }
  | { type: 'focusChanged'; focused: boolean }
  | { type: 'selectionChanged'; anchor: number; head: number }
  | { type: 'tableSelectionChanged'; text?: string }
  | {
      type: 'viewStateChanged'
      anchor: number
      visualScrollTop: number
      source: 'visual'
    }
  | {
      type: 'stateSnapshot'
      requestId: string
      selection: { anchor: number; head: number }
      viewState: {
        anchor: number
        visualScrollTop: number
        source: 'visual'
      }
    }
  | {
      type: 'edit'
      id: number
      /** The preceding edit when it had not been confirmed yet. */
      previousId?: number
      version: number
      from: number
      to: number
      insert: string
    }
  | { type: 'undo' | 'redo' }
  | { type: 'resolveResource'; requestId: string; path: string }
  | {
      type: 'describeReference'
      requestId: string
      kind: ReferenceKind
      key: string
    }
  | { type: 'openReference'; kind: ReferenceKind; key: string }
  | {
      type: 'insertImage'
      requestId: string
      name: string
      mimeType: string
      bytes: number[]
    }
  /** An image dragged from VS Code, which arrives as a URI without bytes. */
  | { type: 'insertImageUri'; requestId: string; uri: string }
  | { type: 'showError'; message: string }
  /** Asks for a column width, starting from the current one. */
  | { type: 'requestColumnWidth'; value: string }
