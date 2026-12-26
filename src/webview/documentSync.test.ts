import { type ChangeSet, EditorState } from '@codemirror/state'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebviewEditQueue } from '../extension/webviewEdits'
import type { HostToWebviewMessage } from '../shared/messages'
import { DocumentSync } from './documentSync'

type Delay = () => number

/** Connects an editor to a simulated VS Code document with message latency. */
function connect(text: string, delay: Delay) {
  let state = EditorState.create({ doc: text })
  const document = { text, version: 1, writable: true }
  const onFailure = vi.fn()

  // Messages in one direction arrive in order, as with postMessage.
  const channel = () => {
    const messages: (() => void)[] = []
    return (deliver: () => void) => {
      messages.push(deliver)
      setTimeout(() => messages.shift()!(), delay())
    }
  }
  const toHost = channel()
  const toWebview = channel()

  const change = (from: number, to: number, insert: string) => {
    document.text = document.text.slice(0, from) + insert + document.text.slice(to)
    document.version += 1
    edits.documentChanged()
  }
  const edits = new WebviewEditQueue(
    {
      get version() {
        return document.version
      },
      getText: () => document.text,
      async replace(from, to, insert) {
        // VS Code refuses an edit if the document changes before it is applied.
        const { version } = document
        await new Promise(resolve => setTimeout(resolve, delay()))
        if (!document.writable || version !== document.version) return false
        if (document.text.slice(from, to) !== insert) change(from, to, insert)
        return true
      },
    },
    message => toWebview(() => receive(message))
  )
  const sync = new DocumentSync(text, 1, {
    send: edit => toHost(() => void edits.enqueue(edit)),
    apply: (changes: ChangeSet) => {
      state = state.update({ changes }).state
    },
    onFailure,
  })
  const receive = (message: HostToWebviewMessage) => {
    if (message.type === 'documentChanged') sync.documentChanged(message)
    else if (message.type === 'editRejected') sync.editRejected(message.editId)
  }

  return {
    document,
    onFailure,
    text: () => state.doc.toString(),
    type(from: number, insert: string, to = from) {
      const transaction = state.update({ changes: { from, to, insert } })
      state = transaction.state
      sync.localChange(transaction.changes)
    },
    externalChange: change,
  }
}

/** Runs timers until none are scheduled, including by pending promises. */
async function settle(): Promise<void> {
  do await vi.runAllTimersAsync()
  while (vi.getTimerCount() > 0)
}

/** Deterministic random numbers, so that failures can be reproduced. */
function random(seed: number): () => number {
  return () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
    return seed / 2_147_483_648
  }
}

describe('document synchronization', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('merges an outside change with edits already on their way', async () => {
    const editor = connect('one\ntwo\n\\end{document}', () => 5)
    editor.type(7, 'A')
    editor.type(8, 'B')
    editor.externalChange(0, 3, 'a longer first line')
    editor.type(9, 'C')
    await settle()

    const expected = 'a longer first line\ntwoABC\n\\end{document}'
    expect(editor.document.text).toBe(expected)
    expect(editor.text()).toBe(expected)
  })

  it('confirms rapid typing without rolling back newer input', async () => {
    const editor = connect('', () => 5)
    for (const [index, character] of [...'typing'].entries()) {
      editor.type(index, character)
      await vi.advanceTimersByTimeAsync(3)
      expect(editor.text()).toBe('typing'.slice(0, index + 1))
    }
    await settle()
    expect(editor.document.text).toBe('typing')
  })

  it('accepts an edit that does not change the text', async () => {
    const editor = connect('abc', () => 5)
    editor.type(0, 'abc', 3)
    editor.type(3, 'd')
    await settle()
    expect(editor.document.text).toBe('abcd')
    expect(editor.onFailure).not.toHaveBeenCalled()
  })

  it('stops retrying and shows the real text if edits are always refused', async () => {
    const editor = connect('saved', () => 5)
    editor.document.writable = false
    editor.type(5, ' lost')
    await settle()
    expect(editor.text()).toBe('saved')
    expect(editor.onFailure).toHaveBeenCalledOnce()

    editor.document.writable = true
    editor.type(5, '!')
    await settle()
    expect(editor.document.text).toBe('saved!')
  })

  it('keeps every character during frequent outside changes', async () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const next = random(seed)
      const editor = connect('% header\nbody:\n\\end{document}\n', () =>
        Math.floor(next() * 12)
      )
      let typed = ''
      let header = '% header'
      for (let step = 0; step < 60; step += 1) {
        if (next() < 0.25) {
          const replacement = '% ' + 'x'.repeat(Math.floor(next() * 20))
          editor.externalChange(0, header.length, replacement)
          header = replacement
        } else {
          const character = String.fromCharCode(97 + (step % 26))
          const position = editor.text().indexOf('body:') + 5 + typed.length
          editor.type(position, character)
          typed += character
        }
        await vi.advanceTimersByTimeAsync(Math.floor(next() * 15))
      }
      await settle()

      const expected = `${header}\nbody:${typed}\n\\end{document}\n`
      expect(editor.document.text, `seed ${seed}`).toBe(expected)
      expect(editor.text(), `seed ${seed}`).toBe(expected)
      expect(editor.onFailure).not.toHaveBeenCalled()
    }
  })

  it('converges when both sides change text at random positions', async () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const next = random(seed)
      const editor = connect('abcdefghij', () => Math.floor(next() * 12))
      for (let step = 0; step < 40; step += 1) {
        const local = next() < 0.6
        const length = (local ? editor.text() : editor.document.text).length
        const from = Math.floor(next() * (length + 1))
        const to = Math.min(length, from + Math.floor(next() * 3))
        const insert = 'xyz\n'.slice(0, Math.floor(next() * 5))
        if (local) editor.type(from, insert, to)
        else editor.externalChange(from, to, insert)
        await vi.advanceTimersByTimeAsync(Math.floor(next() * 15))
      }
      await settle()
      expect(editor.text(), `seed ${seed}`).toBe(editor.document.text)
    }
  })
})
