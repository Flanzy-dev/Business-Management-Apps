import type { StateCreator } from 'zustand'
import { createJSONStorage, persist, type PersistOptions } from 'zustand/middleware'
import { getStorageAdapter } from '../lib/storage/storageAdapter'
import type { StoreKey } from '../lib/storage/storageKeys'

/**
 * persist() bound to the app's storage seam, with the store's key typed as a
 * registered StoreKey. A key that isn't in PERSISTED_STORES (storageKeys.ts),
 * a typo or a rename, is a compile error. Before, it was a string literal:
 * the store kept persisting under its new name while backups, restore and
 * sync, which only know registered keys, silently stopped seeing it.
 *
 * `version` and `migrate` stay inline at each call site on purpose:
 * src/lib/__tests__/storeVersions.test.ts reads each store's version straight
 * out of its source file to check it against STORE_VERSIONS.
 */
export function persisted<T>(
  name: StoreKey,
  creator: StateCreator<T, [['zustand/persist', unknown]], []>,
  options: Omit<PersistOptions<T, unknown>, 'name' | 'storage'> = {}
) {
  return persist<T, [], [], unknown>(creator, {
    ...options,
    name,
    storage: createJSONStorage(getStorageAdapter),
  })
}
