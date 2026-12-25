import type { MyStore } from '@laffa/api'
import { createContext, useContext } from 'react'

export const MyStoreContext = createContext<MyStore | null>(null)

/** The store of the merchant. Every page of the dashboard is inside the shell, which waits until it is loaded. */
export function useMyStore(): MyStore {
  const store = useContext(MyStoreContext)
  if (!store) throw new Error('useMyStore needs the MerchantShell around it.')
  return store
}
