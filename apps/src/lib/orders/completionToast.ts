// What the success toast says once an order is completed. A plain module (not
// inline in WorkOrderEditor.tsx) so the wording rule is testable: an unpaid
// "invoice later" order must never tell the cashier money was received.
import type { WorkOrder } from '../../store/workOrderStore'
import { formatCurrency } from '../format/numbers'
import { formatDate } from '../format/dates'
import { orderLabel } from '../format/entities'
import { translate } from '../i18n'
import { settlesOnCompletion } from './orderPayment'

export interface CompletionToastText {
  title: string
  description: string
}

type CompletedOrder = Pick<WorkOrder, 'orderNumber' | 'orderNumberSuffix' | 'total' | 'paymentMethod' | 'paymentDueDate'>

export function completionToastText(order: CompletedOrder): CompletionToastText {
  const label = orderLabel(order.orderNumber, order.orderNumberSuffix)
  const amount = formatCurrency(order.total)

  if (settlesOnCompletion(order.paymentMethod)) {
    return {
      title: translate('workOrders.orderCompletedTitle'),
      description: translate('workOrders.orderCompletedDescription', { order: label, amount }),
    }
  }

  return {
    title: translate('workOrders.orderCompletedUnpaidTitle'),
    description: order.paymentDueDate
      ? translate('workOrders.orderCompletedUnpaidDescription', { order: label, amount, date: formatDate(order.paymentDueDate) })
      : translate('workOrders.orderCompletedUnpaidNoDueDescription', { order: label, amount }),
  }
}
