// The moves an appointment can make once booked (src/lib/customers/appointmentStatus.ts).
import { describe, it, expect } from 'vitest'
import {
  appointmentActions,
  isActiveAppointment,
  startOrderPath,
  statusAfter,
  APPOINTMENT_STATUS_KEYS,
  APPOINTMENT_ACTION_KEYS,
  type AppointmentStatus,
} from '../customers/appointmentStatus'

const ALL: AppointmentStatus[] = ['scheduled', 'arrived', 'in-progress', 'completed', 'cancelled', 'no-show']

describe('appointmentActions', () => {
  it('offers a booking every move until it is under way', () => {
    expect(appointmentActions({ status: 'scheduled', isWalkIn: false })).toEqual(['arrive', 'start', 'noShow', 'cancel'])
    expect(appointmentActions({ status: 'arrived', isWalkIn: false })).toEqual(['start', 'noShow', 'cancel'])
    expect(appointmentActions({ status: 'in-progress', isWalkIn: false })).toEqual(['complete', 'cancel'])
  })

  it('never asks whether a walk-in arrived or showed up: it is at the counter', () => {
    expect(appointmentActions({ status: 'arrived', isWalkIn: true })).toEqual(['start', 'cancel'])
  })

  it('offers nothing once finished, so a finished one leaves the queue for good', () => {
    for (const status of ['completed', 'cancelled', 'no-show'] as const) {
      expect(appointmentActions({ status, isWalkIn: true })).toEqual([])
      expect(isActiveAppointment(status)).toBe(false)
    }
  })

  it('moves every offered action to a status the store accepts', () => {
    for (const status of ALL) {
      for (const action of appointmentActions({ status, isWalkIn: false })) {
        expect(ALL).toContain(statusAfter(action))
        expect(APPOINTMENT_ACTION_KEYS[action]).toBeTruthy()
      }
      expect(APPOINTMENT_STATUS_KEYS[status]).toBeTruthy()
    }
  })
})

describe('startOrderPath', () => {
  it('opens New order with the owner and vehicle already picked', () => {
    const path = startOrderPath({ vehicleId: 'v-1', customerId: 'c-1', companyId: null })
    const params = new URLSearchParams(path.split('?')[1])
    expect(path.startsWith('/work-orders?')).toBe(true)
    expect(Object.fromEntries(params)).toEqual({ new: '1', ownerType: 'customer', ownerId: 'c-1', vehicleId: 'v-1' })
  })

  it('still opens New order for a booking with no owner or car on file', () => {
    expect(startOrderPath({ vehicleId: null, customerId: null, companyId: null })).toBe('/work-orders?new=1')
    expect(startOrderPath({ vehicleId: 'v-2', customerId: null, companyId: null })).toBe('/work-orders?new=1&vehicleId=v-2')
  })
})
