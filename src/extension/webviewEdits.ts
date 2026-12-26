import type { HostToWebviewMessage, WebviewToHostMessage } from '../shared/messages'

type EditMessage = Extract<WebviewToHostMessage, { type: 'edit' }>

/** Document access using the webview's line endings and offsets. */
export type EditableDocument = {
  readonly version: number
  getText: () => string
  replace: (from: number, to: number, insert: string) => PromiseLike<boolean>
}

/**
 * Applies edits from one webview in order and reports their outcome.
 *
 * An edit is accepted only if the document is exactly as the webview assumed:
 * either at the stated version, or as left by the webview's previous edit.
 */
export class WebviewEditQueue {
  private queue: Promise<unknown> = Promise.resolve()
  private applying: { id: number; text: string; version?: number } | undefined
  private lastApplied: { id: number; version: number } | undefined

  constructor(
    private readonly document: EditableDocument,
    private readonly post: (message: HostToWebviewMessage) => void
  ) {}

  /** Applies an edit after earlier ones, resolving to whether it succeeded. */
  enqueue(edit: EditMessage): Promise<boolean> {
    const result = this.queue.then(() => this.apply(edit))
    this.queue = result
    return result
  }

  /** Forwards a document change, identifying it if this webview caused it. */
  documentChanged(): void {
    const text = this.document.getText()
    let editId: number | undefined
    if (
      this.applying &&
      this.applying.version === undefined &&
      this.applying.text === text
    ) {
      this.applying.version = this.document.version
      editId = this.applying.id
    }
    this.post({
      type: 'documentChanged',
      text,
      version: this.document.version,
      editId,
    })
  }

  private async apply(edit: EditMessage): Promise<boolean> {
    const before = this.document.getText()
    if (
      !this.isCurrent(edit) ||
      edit.from < 0 ||
      edit.to < edit.from ||
      edit.to > before.length
    ) {
      this.post({ type: 'editRejected', editId: edit.id })
      return false
    }

    const applying: NonNullable<typeof this.applying> = {
      id: edit.id,
      text: before.slice(0, edit.from) + edit.insert + before.slice(edit.to),
    }
    this.applying = applying
    try {
      const applied = await this.document.replace(
        edit.from,
        edit.to,
        edit.insert
      )
      if (!applied) {
        this.post({ type: 'editRejected', editId: edit.id })
        return false
      }
      // Replacing text with identical text does not raise a change event.
      if (applying.version === undefined) this.documentChanged()
      this.lastApplied = {
        id: edit.id,
        version: applying.version ?? this.document.version,
      }
      return true
    } catch (error) {
      console.error('Could not apply a visual editor change', error)
      this.post({ type: 'editRejected', editId: edit.id })
      return false
    } finally {
      this.applying = undefined
    }
  }

  private isCurrent(edit: EditMessage): boolean {
    if (edit.previousId === undefined) {
      return edit.version === this.document.version
    }
    return (
      this.lastApplied?.id === edit.previousId &&
      this.lastApplied.version === this.document.version
    )
  }
}
