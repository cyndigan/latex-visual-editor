import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'

/** A menu command, with what was typed for it. */
export type MenuRequest = { command: string; value?: string }
type UIContextValue = {
  /** A command waiting for the table to be rebuilt. */
  request: MenuRequest | null
  requestCommand(request: MenuRequest): void
  clearRequest(): void
}

const UIContext = createContext<UIContextValue | null>(null)

export function TableUIProvider({ children }: PropsWithChildren) {
  const [request, setRequest] = useState<MenuRequest | null>(null)
  const clearRequest = useCallback(() => setRequest(null), [])
  const value = useMemo(
    () => ({ request, requestCommand: setRequest, clearRequest }),
    [request, clearRequest]
  )
  return <UIContext.Provider value={value}>{children}</UIContext.Provider>
}

export function useTableUI() {
  const value = useContext(UIContext)
  if (!value) throw new Error('TableUIProvider is missing')
  return value
}
