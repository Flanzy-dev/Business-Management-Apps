import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useExpenseStore, EXPENSE_CATEGORIES, type Expense } from '../../store/expenseStore'
import { deleteExpenseWithStockReversal, updateExpenseWithStockReversal } from '../../lib/ops/inventoryOps'
import { parseNewEntityRequest } from '../../lib/orders/returnTrip'
import { useConfirmStore, useToastStore } from '../../store/uiStores'
import { filterExpenses } from '../../lib/reports/expenseForm'
import { formatCurrency } from '../../lib/format/numbers'
import { formatMonthYear, type DateLocale } from '../../lib/format/dates'
import { expenseCategoryLabel } from '../../lib/format/entities'
import { useTranslation } from '../../lib/i18n'
import { Plus, Receipt } from 'lucide-react'
import { EmptyState } from '../../components/ui/EmptyState'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { Select } from '../../components/ui/Input'
import { ExpenseFormDialog } from '../../components/expenses/ExpenseFormDialog'
import { restoreWithVendor, takeExpenseDraft } from '../../lib/reports/expenseDraftStash'
import type { ExpenseDraft } from '../../lib/reports/expenseForm'
import { ExpenseTable } from '../../components/expenses/ExpenseTable'
import { keepOnlyTab } from '../../lib/app/navigation'

export default function Expenses() {
  const { t, tc, language } = useTranslation()
  const dateLocale: DateLocale = language === 'id' ? 'id-ID' : 'en-US'
  const { expenses } = useExpenseStore()
  const requestConfirm = useConfirmStore((s) => s.request)
  const showToast = useToastStore((s) => s.show)
  const [searchParams, setSearchParams] = useSearchParams()
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const [pendingVendor, setPendingVendor] = useState<string | undefined>(undefined)
  const [restoredDraft, setRestoredDraft] = useState<ExpenseDraft | null>(null)
  const [filterCategory, setFilterCategory] = useState('')
  const [filterMonth, setFilterMonth] = useState('')

  const filtered = filterExpenses(expenses, filterCategory, filterMonth)
  const totalFiltered = filtered.reduce((sum, e) => sum + e.amount, 0)
  const months = [...new Set(expenses.map((e) => e.date.slice(0, 7)))].sort().reverse()

  const openCreate = () => {
    setEditing(null)
    setPendingVendor(undefined)
    setRestoredDraft(null)
    setShowModal(true)
  }

  const openEdit = (e: Expense) => {
    setEditing(e)
    setRestoredDraft(null)
    setShowModal(true)
  }

  // Arrival from Suppliers after "+ Add new supplier…" — reopen Add Expense
  // with the newly created supplier preselected as Vendor. Mirrors the
  // existing Work Order <-> Companies "add new driver" round trip.
  useEffect(() => {
    if (parseNewEntityRequest(searchParams).open) {
      // Reopen whatever was being typed before the detour, edit or new.
      const vendor = searchParams.get('vendor') || undefined
      const stashed = takeExpenseDraft()
      setEditing(stashed?.editingId ? (expenses.find((e) => e.id === stashed.editingId) ?? null) : null)
      setRestoredDraft(restoreWithVendor(stashed, vendor))
      setPendingVendor(vendor)
      setShowModal(true)
      setSearchParams((prev) => keepOnlyTab(prev), { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setSearchParams etc. are stable setters; only searchParams should retrigger this
  }, [searchParams])

  const handleDelete = (id: string) => {
    requestConfirm(
      { title: t('expenses.deleteConfirmTitle'), message: t('expenses.deleteConfirmMessage') },
      () => {
        const description = expenses.find((e) => e.id === id)?.description ?? ''
        deleteExpenseWithStockReversal(id)
        showToast({ tone: 'success', title: t('common.deletedToast', { name: description }) })
      }
    )
  }

  return (
    <div>
      <PageHeader
        title={t('expenses.title')}
        action={
          <Button variant="primary" icon={Plus} onClick={openCreate}>
            {t('expenses.addExpense')}
          </Button>
        }
      />

      <div className="bg-surface-card border border-border-2 rounded-radius-md p-4 mb-6">
        <div className="flex justify-between items-center">
          <div>
            <p className="text-caption">
              {filterCategory || filterMonth ? t('expenses.filteredTotal') : t('expenses.allTimeTotal')}
            </p>
            <p className="text-kpi text-text-primary">{formatCurrency(totalFiltered)}</p>
          </div>
          <p className="text-text-secondary">{tc('expenses.expenseCount', filtered.length)}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 mb-4">
        <div className="w-48">
          <Select aria-label={t('expenses.categoryFilterLabel')} value={filterCategory} onChange={e => setFilterCategory(e.target.value)}>
            <option value="">{t('expenses.allCategories')}</option>
            {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{expenseCategoryLabel(c)}</option>)}
          </Select>
        </div>
        <div className="w-48">
          <Select aria-label={t('expenses.monthFilterLabel')} value={filterMonth} onChange={e => setFilterMonth(e.target.value)}>
            <option value="">{t('expenses.allTime')}</option>
            {months.map(m => (
              <option key={m} value={m}>
                {formatMonthYear(m + '-01', dateLocale)}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title={filterCategory || filterMonth ? t('expenses.emptyTitleFiltered') : t('expenses.emptyTitleNone')}
          message={filterCategory || filterMonth ? t('expenses.emptyMessageFiltered') : t('expenses.emptyMessageNone')}
        />
      ) : (
        <ExpenseTable expenses={filtered} onEdit={openEdit} onDelete={handleDelete} />
      )}

      <ExpenseFormDialog
        open={showModal}
        editing={editing}
        prefillVendor={pendingVendor}
        restoredDraft={restoredDraft}
        onClose={() => setShowModal(false)}
        onUpdate={updateExpenseWithStockReversal}
      />
    </div>
  )
}
