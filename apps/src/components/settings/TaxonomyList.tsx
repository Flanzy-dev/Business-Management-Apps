import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useTranslation } from '../../lib/i18n'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { IconButton } from '../ui/IconButton'
import { Input } from '../ui/Input'

interface TaxonomyEntry {
  id: string
  name: string
}

/**
 * Editor for one of the shop's configurable lists (service item types, product
 * categories). Both lists mix two kinds of row:
 *
 * - **Built-in** — the app owns the name and translates it per language, so the
 *   row shows the translated label and no rename field. Renaming one would
 *   replace the stored name the translation is keyed on, silently switching the
 *   entry to that one language for everybody (see entities.ts). Delete still
 *   works, guarded by the caller's deletion policy.
 * - **Custom** — the shop's own text, editable, shown exactly as typed in every
 *   language because there's nothing to translate it to.
 */
export function TaxonomyList({
  entries,
  label,
  isBuiltin,
  onRename,
  onDelete,
  onAdd,
  addPlaceholder,
}: {
  entries: TaxonomyEntry[]
  label: (name: string) => string
  isBuiltin: (name: string) => boolean
  /** Called once per finished edit (blur or Enter), never per keystroke.
   *  Returns an error to show under the field, or null when it was applied. */
  onRename: (id: string, name: string) => string | null
  /** Receives the translated label so confirm copy reads in the current language. */
  onDelete: (id: string, label: string) => void
  onAdd: (name: string) => void
  addPlaceholder: string
}) {
  const { t } = useTranslation()
  const [newName, setNewName] = useState('')

  const handleAdd = () => {
    const name = newName.trim()
    if (!name) return
    onAdd(name)
    setNewName('')
  }

  return (
    <>
      <div className="space-y-2 mb-4">
        {entries.map((entry) => {
          const displayName = label(entry.name)
          return (
            <div key={entry.id} className="flex items-center gap-2">
              {isBuiltin(entry.name) ? (
                <div className="flex-1 flex items-center gap-2 h-[34px]">
                  <span className="text-sm text-fg-1">{displayName}</span>
                  <Badge>{t('settings.builtinBadge')}</Badge>
                </div>
              ) : (
                <RenameField entry={entry} onRename={onRename} />
              )}
              <IconButton label={t('common.deleteNamed', { name: displayName })} onClick={() => onDelete(entry.id, displayName)}>
                <Trash2 size={16} />
              </IconButton>
            </div>
          )
        })}
      </div>

      <div className="flex items-center gap-2">
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={addPlaceholder}
          aria-label={addPlaceholder}
          wrapperClassName="flex-1"
          onKeyDown={(e) => { if (e.key === 'Enter') handleAdd() }}
        />
        <Button variant="secondary" icon={Plus} onClick={handleAdd} disabled={!newName.trim()}>
          {t('common.add')}
        </Button>
      </div>
    </>
  )
}

/**
 * A custom row's name field. It edits a local draft and commits once, on blur
 * or Enter (Escape reverts), because a rename is not free: a product category
 * rename moves every product filed under the old name. Committing per keystroke
 * also meant every half-typed name was written and synced to other devices.
 *
 * `draft` is null while the row isn't being edited, so the field shows the
 * stored name and a rename arriving from another device appears as it lands.
 */
function RenameField({
  entry,
  onRename,
}: {
  entry: TaxonomyEntry
  onRename: (id: string, name: string) => string | null
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const commit = () => {
    if (draft === null) return
    const result = onRename(entry.id, draft)
    setError(result)
    // On error keep the draft so the shop can fix it; on success show the stored name.
    if (result === null) setDraft(null)
  }

  const revert = () => {
    setDraft(null)
    setError(null)
  }

  return (
    <Input
      value={draft ?? entry.name}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        else if (e.key === 'Escape') revert()
      }}
      error={error ?? undefined}
      aria-label={t('common.renameNamed', { name: entry.name })}
      wrapperClassName="flex-1"
    />
  )
}
