import { useTranslation } from '../../lib/i18n'
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card'
import { ShortcutList } from '../layout/ShortcutList'

/** Settings' copy of the "?" cheatsheet. The same ShortcutList, so it can't
 *  drift from the bindings the way its old hand-written list had. */
export function KeyboardShortcutsCard() {
  const { t } = useTranslation()
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{t('settings.keyboardShortcutsTitle')}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="max-w-md">
          <ShortcutList />
        </div>
      </CardContent>
    </Card>
  )
}
