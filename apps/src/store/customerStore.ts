import { create } from 'zustand'
import { persisted } from './persisted'
import { newEntity, updateById, removeById, findById } from './entityHelpers'

export interface Customer {
  id: string
  name: string
  phone: string
  email: string
  address: string
  notes: string
  createdAt: string
}

interface CustomerStore {
  customers: Customer[]
  addCustomer: (customer: Omit<Customer, 'id' | 'createdAt'>) => Customer
  addCustomers: (customers: Omit<Customer, 'id' | 'createdAt'>[]) => Customer[]
  updateCustomer: (id: string, data: Partial<Customer>) => void
  deleteCustomer: (id: string) => void
  getCustomer: (id: string) => Customer | undefined
}

export const useCustomerStore = create<CustomerStore>()(
  persisted(
    'customer-store',
    (set, get) => ({
      customers: [],

      addCustomer: (data) => {
        const customer = newEntity(data)
        set((state) => ({ customers: [...state.customers, customer] }))
        return customer
      },

      // Bulk insert in one set() — the Excel-history import
      // (src/lib/customers/customerHistoryImport.ts) adds ~170 at once; same reasoning
      // as inventoryStore.addProducts.
      addCustomers: (list) => {
        const created = list.map((data) => newEntity(data))
        set((state) => ({ customers: [...state.customers, ...created] }))
        return created
      },

      updateCustomer: (id, data) => {
        set((state) => ({ customers: updateById(state.customers, id, data) }))
      },

      deleteCustomer: (id) => {
        set((state) => ({ customers: removeById(state.customers, id) }))
      },

      getCustomer: (id) => {
        return findById(get().customers, id)
      },
    })
  )
)
