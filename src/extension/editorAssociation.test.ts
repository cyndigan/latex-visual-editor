import { beforeEach, describe, expect, it, vi } from 'vitest'

const visual = 'latexVisualEditor.editor'
const settings = vi.hoisted(() => ({
  preference: 'Previous editor',
  global: undefined as Record<string, string> | undefined,
  workspace: undefined as Record<string, string> | undefined,
}))

vi.mock('vscode', () => ({
  ConfigurationTarget: { Global: 1, Workspace: 2 },
  window: { showWarningMessage: vi.fn() },
  workspace: {
    workspaceFolders: [{}],
    getConfiguration: () => ({
      get: () => settings.preference,
      inspect: () => ({
        globalValue: settings.global,
        workspaceValue: settings.workspace,
      }),
      update: async (
        _key: string,
        value: Record<string, string>,
        target: number
      ) => {
        settings[target === 1 ? 'global' : 'workspace'] = value
      },
    }),
  },
}))

import { TexEditorAssociation } from './editorAssociation'

function createAssociation() {
  const memento = () => {
    const values = new Map<string, unknown>()
    return {
      get: (key: string, fallback?: unknown) => values.get(key) ?? fallback,
      update: async (key: string, value: unknown) => void values.set(key, value),
    }
  }
  return new TexEditorAssociation(
    { globalState: memento(), workspaceState: memento() } as never,
    visual
  )
}

describe('LaTeX editor association', () => {
  beforeEach(() => {
    settings.preference = 'Previous editor'
    settings.global = undefined
    settings.workspace = undefined
  })

  it('stores the default editor in user settings, not the project', async () => {
    settings.global = { '*.md': 'other' }
    await createAssociation().update({ requestedByUser: false })
    expect(settings.global).toEqual({ '*.md': 'other', '*.tex': visual })
    expect(settings.workspace).toBeUndefined()
  })

  it('remembers the last editor the user chose', async () => {
    const association = createAssociation()
    await association.recordMode('source')
    expect(settings.global).toEqual({ '*.tex': 'default' })
    await association.update({ requestedByUser: false })
    expect(settings.global).toEqual({ '*.tex': 'default' })
  })

  it('changes an existing project association only on request', async () => {
    settings.workspace = { '*.tex': 'default' }
    const association = createAssociation()
    await association.update({ requestedByUser: false })
    expect(settings.workspace).toEqual({ '*.tex': 'default' })
    expect(settings.global).toBeUndefined()

    await association.recordMode('visual')
    expect(settings.workspace).toEqual({ '*.tex': visual })
  })

  it('does not replace another extension when a file is opened', async () => {
    settings.global = { '*.tex': 'someone.else' }
    await createAssociation().update({ requestedByUser: false })
    expect(settings.global).toEqual({ '*.tex': 'someone.else' })
  })

  it('follows a fixed preference', async () => {
    settings.preference = 'Source editor'
    await createAssociation().recordMode('visual')
    expect(settings.global).toEqual({ '*.tex': 'default' })
  })
})
