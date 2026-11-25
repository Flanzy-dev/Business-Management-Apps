import { PackageSearch, Plus, Wrench } from 'lucide-react'
import { EmptyState } from '../ui/EmptyState'
import { Button } from '../ui/Button'
import { useTranslation } from '../../lib/i18n'

/**
 * Services-only with an empty catalog and no search typed is "you haven't
 * added any services yet," not "nothing matched" — every other empty case
 * (a search, or an empty product category) is.
 */
export function CatalogEmptyState({
  showingServicesOnly,
  query,
  onAddCustom,
}: {
  showingServicesOnly: boolean
  query: string
  /** A miss usually means the shop sells something not in the catalog yet:
   *  offer it as a custom line named after what was typed. */
  onAddCustom: (description: string) => void
}) {
  const { t } = useTranslation()

  const q = query.trim()
  if (showingServicesOnly && !q) {
    return (
      <EmptyState
        icon={Wrench}
        title={t('workOrders.catalogNoServices')}
        message={t('workOrders.catalogNoServicesHint')}
      />
    )
  }

  return (
    <EmptyState
      icon={showingServicesOnly ? Wrench : PackageSearch}
      title={t('workOrders.catalogNoMatch')}
      message={t('workOrders.catalogNoMatchHint')}
      action={q && (
        <Button variant="secondary" icon={Plus} onClick={() => onAddCustom(q)}>
          {t('workOrders.addQueryAsCustom', { query: q })}
        </Button>
      )}
    />
  )
}
