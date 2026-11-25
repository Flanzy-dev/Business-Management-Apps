// What can happen to an appointment once it is on the schedule. Before this
// the Appointments page could only add one: nothing ever marked a booking
// arrived, started its order, or took a walk-in out of the queue, so every
// walk-in waited forever and a vehicle with any booking could never be deleted
// (deletion.ts refuses while an appointment still points at it).
import type { Appointment } from '../../store/appointmentStore'
import { ownerOf } from '../vehicles/vehicleOwner'
import { workOrderReturnPath } from '../orders/returnTrip'

export type AppointmentStatus = Appointment['status']
export type AppointmentAction = 'arrive' | 'start' | 'complete' | 'noShow' | 'cancel'

const FINISHED: ReadonlySet<AppointmentStatus> = new Set(['completed', 'cancelled', 'no-show'])

/** Still on the schedule or in the queue: not done, cancelled or a no-show. */
export function isActiveAppointment(status: AppointmentStatus): boolean {
  return !FINISHED.has(status)
}

const NEXT_STATUS: Record<AppointmentAction, AppointmentStatus> = {
  arrive: 'arrived',
  start: 'in-progress',
  complete: 'completed',
  noShow: 'no-show',
  cancel: 'cancelled',
}

export function statusAfter(action: AppointmentAction): AppointmentStatus {
  return NEXT_STATUS[action]
}

/**
 * The status moves offered for an appointment, in menu order. A walk-in is
 * already at the counter (it is created `arrived`), so it is never offered
 * "arrived" or "no-show"; a finished appointment offers none.
 */
export function appointmentActions(apt: Pick<Appointment, 'status' | 'isWalkIn'>): AppointmentAction[] {
  switch (apt.status) {
    case 'scheduled':
      return apt.isWalkIn ? ['start', 'cancel'] : ['arrive', 'start', 'noShow', 'cancel']
    case 'arrived':
      return apt.isWalkIn ? ['start', 'cancel'] : ['start', 'noShow', 'cancel']
    case 'in-progress':
      return ['complete', 'cancel']
    default:
      return []
  }
}

/** The i18n key (under `appointments.`) for each status's label. */
export const APPOINTMENT_STATUS_KEYS: Record<AppointmentStatus, string> = {
  scheduled: 'statusScheduled',
  arrived: 'statusArrived',
  'in-progress': 'statusInProgress',
  completed: 'statusCompleted',
  cancelled: 'statusCancelled',
  'no-show': 'statusNoShow',
}

/** The i18n key (under `appointments.`) for each action's menu label. */
export const APPOINTMENT_ACTION_KEYS: Record<AppointmentAction, string> = {
  arrive: 'actionArrive',
  start: 'actionStart',
  complete: 'actionComplete',
  noShow: 'actionNoShow',
  cancel: 'actionCancel',
}

/**
 * Where "Start order" goes: the New order dialog with this booking's owner
 * and vehicle already picked, the same round trip Vehicles and Reminders use.
 */
export function startOrderPath(apt: Pick<Appointment, 'vehicleId' | 'customerId' | 'companyId'>): string {
  const owner = ownerOf(apt)
  const extra = apt.vehicleId ? { vehicleId: apt.vehicleId } : undefined
  if (owner) return workOrderReturnPath(owner.type, owner.id, extra)
  return apt.vehicleId ? `/work-orders?new=1&vehicleId=${encodeURIComponent(apt.vehicleId)}` : '/work-orders?new=1'
}
