import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'

/** A menu command waiting for the table to be rebuilt. */
export type MenuRequest = { command: string }
type Dialog = 'help' | 'width' | null
type UIContextValue = {
  request: MenuRequest | null
  dialog: Dialog
  requestCommand(request: MenuRequest): void
  clearRequest(): void
  setDialog(dialog: Dialog): void
}

const UIContext = createContext<UIContextValue | null>(null)

export function TableUIProvider({ children }: PropsWithChildren) {
  const [dialog, setDialogState] = useState<Dialog>(null)
  const [request, setRequest] = useState<MenuRequest | null>(null)
  const clearRequest = useCallback(() => setRequest(null), [])
  const setDialog = useCallback((next: Dialog) => {
    setRequest(null)
    setDialogState(next)
  }, [])
  const value = useMemo(
    () => ({
      request,
      dialog,
      requestCommand: setRequest,
      clearRequest,
      setDialog,
    }),
    [request, dialog, clearRequest, setDialog]
  )
  return <UIContext.Provider value={value}>{children}</UIContext.Provider>
}

export function useTableUI() {
  const value = useContext(UIContext)
  if (!value) throw new Error('TableUIProvider is missing')
  return value
}
