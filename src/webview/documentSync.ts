import { ChangeSet, Text } from '@codemirror/state'
import type { HostToWebviewMessage, WebviewToHostMessage } from '../shared/messages'
import { findMinimalTextChange } from '../shared/textChange'

type EditMessage = Extract<WebviewToHostMessage, { type: 'edit' }>
type DocumentChangedMessage = Extract<
  HostToWebviewMessage,
  { type: 'documentChanged' }
>

type SentEdit = { id: number; changes: ChangeSet }

type DocumentSyncOptions = {
  /** Sends an edit to the extension host. */
  send: (edit: EditMessage) => void
  /** Applies changes made outside this webview to the editor. */
  apply: (changes: ChangeSet) => void
  /** Reports that the host repeatedly refused an edit. */
  onFailure: () => void
}

const MAX_REJECTIONS = 6
const RETRY_DELAY = 20

/**
 * Keeps the editor in step with the VS Code document.
 *
 * `confirmed` is the last text known to be in the VS Code document. Local
 * changes stay in `sent` and `unsent` until the host confirms them. A change
 * made elsewhere is merged with those pending changes, as in collaborative
 * editing, so that neither side overwrites the other.
 */
export class DocumentSync {
  private confirmed: Text
  private sent: SentEdit[] = []
  private unsent: ChangeSet | null = null
  private nextId = 1
  private rejections = 0
  private retryTimer: ReturnType<typeof setTimeout> | undefined

  constructor(
    text: string,
    private version: number,
    private readonly options: DocumentSyncOptions
  ) {
    this.confirmed = toText(text)
  }

  /** Records and sends a change the user made in this editor. */
  localChange(changes: ChangeSet): void {
    this.unsent = this.unsent ? this.unsent.compose(changes) : changes
    if (this.retryTimer === undefined) this.flush()
  }

  /** Handles the VS Code document changing, here or elsewhere. */
  documentChanged(message: DocumentChangedMessage): void {
    if (message.version < this.version) return
    // Refusals caused by the document changing are expected; retry those.
    if (message.version > this.version) this.rejections = 0
    this.version = message.version

    const [first] = this.sent
    if (first && first.id === message.editId) {
      this.sent.shift()
      this.confirmed = first.changes.apply(this.confirmed)
    }
    this.mergeExternalText(message.text)
  }

  /** Resends pending changes after the host refused an edit. */
  editRejected(editId: number): void {
    // Edits sent after a refused edit are refused too. Handle only the first.
    if (this.sent[0]?.id !== editId) return

    this.unsent = this.pendingChanges()
    this.sent = []
    this.rejections += 1
    if (this.rejections >= MAX_REJECTIONS) {
      this.discardPendingChanges()
      this.options.onFailure()
      return
    }
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined
      this.flush()
    }, RETRY_DELAY * (this.rejections - 1))
  }

  private mergeExternalText(text: string): void {
    const before = this.confirmed.toString()
    if (before === text) return

    let external = ChangeSet.of(
      findMinimalTextChange(before, text),
      this.confirmed.length
    )
    this.confirmed = external.apply(this.confirmed)
    const mergeWith = (local: ChangeSet): ChangeSet => {
      const merged = local.map(external, true)
      external = external.map(local)
      return merged
    }
    this.sent = this.sent.map(edit => ({
      ...edit,
      changes: mergeWith(edit.changes),
    }))
    if (this.unsent) this.unsent = mergeWith(this.unsent)
    this.options.apply(external)
  }

  private flush(): void {
    const changes = this.unsent
    this.unsent = null
    if (!changes || changes.empty) return

    const id = this.nextId++
    const previous = this.sent.at(-1)
    const before = this.sent.reduce(
      (text, edit) => edit.changes.apply(text),
      this.confirmed
    )
    this.sent.push({ id, changes })
    this.options.send({
      type: 'edit',
      id,
      previousId: previous?.id,
      version: this.version,
      ...coveringReplacement(before, changes),
    })
  }

  private pendingChanges(): ChangeSet | null {
    const all = this.sent.map(edit => edit.changes)
    if (this.unsent) all.push(this.unsent)
    return all.length
      ? all.reduce((combined, changes) => combined.compose(changes))
      : null
  }

  private discardPendingChanges(): void {
    const pending = this.pendingChanges()
    this.sent = []
    this.unsent = null
    this.rejections = 0
    if (pending) this.options.apply(pending.invert(this.confirmed))
  }
}

/** Covers all changed ranges with one replacement. */
function coveringReplacement(
  before: Text,
  changes: ChangeSet
): { from: number; to: number; insert: string } {
  let from = before.length
  let to = 0
  let insertFrom = changes.newLength
  let insertTo = 0
  changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    from = Math.min(from, fromA)
    to = Math.max(to, toA)
    insertFrom = Math.min(insertFrom, fromB)
    insertTo = Math.max(insertTo, toB)
  })
  return {
    from,
    to,
    insert: changes.apply(before).sliceString(insertFrom, insertTo, '\n'),
  }
}

function toText(text: string): Text {
  return Text.of(text.split('\n'))
}
