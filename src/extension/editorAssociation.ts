import * as vscode from 'vscode'

const PREVIOUS_EDITOR_MODE_KEY = 'latexVisualEditor.previousEditorMode'
const TEX_PATTERN = '*.tex'

export type EditorMode = 'source' | 'visual'
type TexFileOpenMode = 'Previous editor' | 'Source editor' | 'Visual editor'

/**
 * Keeps VS Code's default editor for LaTeX files in line with the user's
 * preference. The association is stored in user settings, so that opening a
 * file never modifies a project.
 */
export class TexEditorAssociation {
  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly visualEditorId: string
  ) {}

  /** Remembers the editor the user explicitly switched to. */
  async recordMode(mode: EditorMode): Promise<void> {
    await this.context.globalState.update(PREVIOUS_EDITOR_MODE_KEY, mode)
    await this.update({ requestedByUser: true })
  }

  async update({ requestedByUser }: { requestedByUser: boolean }): Promise<void> {
    if (!vscode.workspace.workspaceFolders?.length) return

    const configuration = vscode.workspace.getConfiguration('workbench')
    const inspected = configuration.inspect<Record<string, string>>(
      'editorAssociations'
    )
    const editorId = this.mode === 'visual' ? this.visualEditorId : 'default'

    // A project may already contain an association, which overrides the user
    // settings. Only change it when the user asks to switch editors.
    const inWorkspace =
      inspected?.workspaceValue?.[TEX_PATTERN] !== undefined
    if (inWorkspace && !requestedByUser) return

    const associations =
      (inWorkspace ? inspected?.workspaceValue : inspected?.globalValue) ?? {}
    const current = associations[TEX_PATTERN]
    if (current === editorId) return
    const isOtherEditor =
      current !== undefined &&
      current !== 'default' &&
      current !== this.visualEditorId
    if (isOtherEditor && !requestedByUser) return

    try {
      await configuration.update(
        'editorAssociations',
        { ...associations, [TEX_PATTERN]: editorId },
        inWorkspace
          ? vscode.ConfigurationTarget.Workspace
          : vscode.ConfigurationTarget.Global
      )
    } catch (error) {
      console.error('Failed to update LaTeX editor association', error)
      void vscode.window.showWarningMessage(
        'LaTeX Visual Editor could not save which editor opens LaTeX files.'
      )
    }
  }

  private get mode(): EditorMode {
    const preference = vscode.workspace
      .getConfiguration('latexVisualEditor')
      .get<TexFileOpenMode>('openTexFilesIn', 'Previous editor')
    if (preference === 'Source editor') return 'source'
    if (preference === 'Visual editor') return 'visual'
    return (
      this.context.globalState.get<EditorMode>(PREVIOUS_EDITOR_MODE_KEY) ??
      this.context.workspaceState.get<EditorMode>(
        PREVIOUS_EDITOR_MODE_KEY,
        'visual'
      )
    )
  }
}
