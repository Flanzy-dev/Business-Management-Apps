import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSupplierStore, Supplier } from '../../store/supplierStore'
import { useToastStore, useConfirmStore } from '../../store/uiStores'
import { deleteSupplierDetaching } from '../../lib/ops/entityOps'
import { filterBySearch } from '../../lib/format/entitySearch'
import { useNewEntityRequest } from '../../hooks/useNewEntityRequest'
import { initialSupplierDraft, supplierDraftFrom, validateSupplierDraft, type SupplierDraft } from '../../lib/inventory/supplierForm'
import { useTranslation } from '../../lib/i18n'
import { Plus, Truck } from 'lucide-react'
import { EmptyState } from '../../components/ui/EmptyState'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { Input } from '../../components/ui/Input'
import { SupplierTable } from '../../components/suppliers/SupplierTable'
import { SupplierFormDialog } from '../../components/suppliers/SupplierFormDialog'
import { useDraftBaseline } from '../../hooks/useDraftBaseline'

export default function Suppliers() {
  const { t, tc } = useTranslation()
  const { suppliers, addSupplier, updateSupplier } = useSupplierStore()
  const showToast = useToastStore((s) => s.show)
  const requestConfirm = useConfirmStore((s) => s.request)
  const navigate = useNavigate()
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Supplier | null>(null)
  const [search, setSearch] = useState('')
  const [returnToExpense, setReturnToExpense] = useState(false)
  const [draft, setDraft] = useState<SupplierDraft>(initialSupplierDraft)
  const patch = (fields: Partial<SupplierDraft>) => setDraft((d) => ({ ...d, ...fields }))
  const { markClean, isDirty } = useDraftBaseline<SupplierDraft>()

  const filtered = filterBySearch(suppliers, search, (s) => [s.name, s.phone])

  const openCreate = () => {
    setEditing(null)
    const seed = initialSupplierDraft()
    setDraft(seed)
    markClean(seed)
    setShowModal(true)
  }

  const closeModal = () => {
    setShowModal(false)
    setEditing(null)
  }

  // Arrival from Expenses via "+ Add new supplier…" — open the Add Supplier
  // form and remember to return there once saved. Mirrors the existing
  // Work Order <-> Companies "add new driver" round trip.
  useNewEntityRequest((shouldReturn) => {
    setReturnToExpense(shouldReturn)
    openCreate()
  }, { returnFlag: 'fromExpense' })

  const openEdit = (s: Supplier) => {
    setEditing(s)
    const seed = supplierDraftFrom(s)
    setDraft(seed)
    markClean(seed)
    setShowModal(true)
  }

  const handleSave = () => {
    // The dialog has already marked a blank name inline; this only guards the write.
    if (!validateSupplierDraft(draft).ok) return

    if (editing) {
      updateSupplier(editing.id, draft)
      showToast({ tone: 'success', title: t('common.updatedToast', { name: draft.name.trim() }) })
    } else {
      const created = addSupplier(draft)
      showToast({ tone: 'success', title: t('common.addedToast', { name: created.name }) })
      if (returnToExpense) {
        setReturnToExpense(false)
        closeModal()
        navigate(`/reports?tab=expenses&new=1&vendor=${encodeURIComponent(created.name)}`)
        return
      }
    }
    closeModal()
  }

  const handleDelete = (id: string) => {
    requestConfirm(
      {
        title: t('suppliers.deleteConfirmTitle'),
        message: t('suppliers.deleteConfirmMessage'),
      },
      () => {
        const { detachedProducts } = deleteSupplierDetaching(id)
        showToast({
          tone: 'success',
          title: t('suppliers.deletedTitle'),
          ...(detachedProducts > 0 ? { description: tc('suppliers.detachedProducts', detachedProducts) } : {}),
        })
      }
    )
  }

  return (
    <div>
      <PageHeader
        title={t('suppliers.title')}
        action={
          <Button variant="primary" icon={Plus} onClick={openCreate}>
            {t('suppliers.addSupplier')}
          </Button>
        }
      />

      <div className="mb-4 md:max-w-xs">
        <Input
          placeholder={t('suppliers.searchPlaceholder')} aria-label={t('suppliers.searchPlaceholder')}
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Truck}
          title={search ? t('suppliers.emptyTitleFiltered') : t('suppliers.emptyTitleNone')}
          message={search ? t('suppliers.emptyMessageFiltered') : t('suppliers.emptyMessageNone')}
        />
      ) : (
        <SupplierTable suppliers={filtered} onEdit={openEdit} onDelete={handleDelete} />
      )}

      <SupplierFormDialog
        open={showModal}
        editing={!!editing}
        draft={draft}
        onChange={patch}
        onClose={closeModal}
        onSave={handleSave}
        dirty={isDirty(draft)}
      />
    </div>
  )
}
