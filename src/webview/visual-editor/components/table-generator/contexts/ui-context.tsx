import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'

export type MenuPosition = { x: number; y: number }
type Dialog = 'help' | 'width' | null
type UIContextValue = {
  openMenu: string | null
  contextMenu: MenuPosition | null
  dialog: Dialog
  openSubmenu(id: string | null): void
  openContextMenu(position: MenuPosition): void
  closeMenu(): void
  setDialog(dialog: Dialog): void
}

const UIContext = createContext<UIContextValue | null>(null)

export function TableUIProvider({ children }: PropsWithChildren) {
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const [dialog, setDialogState] = useState<Dialog>(null)
  const [contextMenu, setContextMenu] = useState<MenuPosition | null>(null)
  const closeMenu = useCallback(() => {
    setOpenMenu(null)
    setContextMenu(null)
  }, [])
  const openContextMenu = useCallback((position: MenuPosition) => {
    setOpenMenu(null)
    setContextMenu(position)
  }, [])
  const setDialog = useCallback((next: Dialog) => {
    closeMenu()
    setDialogState(next)
  }, [closeMenu])
  const value = useMemo(
    () => ({
      openMenu,
      contextMenu,
      dialog,
      openSubmenu: setOpenMenu,
      openContextMenu,
      closeMenu,
      setDialog,
    }),
    [openMenu, contextMenu, dialog, openContextMenu, closeMenu, setDialog]
  )
  return <UIContext.Provider value={value}>{children}</UIContext.Provider>
}

export function useTableUI() {
  const value = useContext(UIContext)
  if (!value) throw new Error('TableUIProvider is missing')
  return value
}
