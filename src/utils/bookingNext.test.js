import { describe, it, expect } from 'vitest'
import { bookingNextStep } from './bookingNext.js'

const today = '2026-10-31'
describe('bookingNextStep', () => {
  it('is null for finished bookings', () => {
    expect(bookingNextStep({ status: 'ส่งมอบแล้ว' }, today)).toBe(null)
    expect(bookingNextStep({ status: 'ถอนจอง' }, today)).toBe(null)
  })
  it('flags an overdue delivery first', () => {
    const s = bookingNextStep({ status: 'รอรถ', bookingDate: '2026-10-20', deliveryDate: '2026-10-28' }, today)
    expect(s.tone).toBe('danger')
    expect(s.text).toMatch(/เลยกำหนดส่งมอบมา 3 วัน/)
  })
  it('warns when finance has been pending over a week', () => {
    const s = bookingNextStep({ status: 'รอผลไฟแนนซ์', bookingDate: '2026-10-01', financeCo: 'KK' }, today)
    expect(s).toEqual({ tone: 'warning', text: 'รอผลไฟแนนซ์ KK มา 30 วันแล้ว — โทรตามผล หรือเตรียมยื่นเจ้าอื่นสำรอง' })
  })
  it('counts down to delivery', () => {
    expect(bookingNextStep({ status: 'รอส่งมอบ', deliveryDate: '2026-11-02' }, today).text).toMatch(/อีก 2 วัน/)
    expect(bookingNextStep({ status: 'รอส่งมอบ', deliveryDate: '2026-10-31' }, today).text).toMatch(/ส่งมอบวันนี้/)
    expect(bookingNextStep({ status: 'รอส่งมอบ' }, today).text).toMatch(/ยังไม่มีวันส่งมอบ/)
  })
  it('asks for a VIN before drawing the car', () => {
    expect(bookingNextStep({ status: 'ซื้อสดรอเบิกรถ' }, today).text).toMatch(/ยังไม่ผูกเลขตัวถัง/)
  })
  it('returns null for unknown statuses', () => {
    expect(bookingNextStep({ status: 'อะไรสักอย่าง' }, today)).toBe(null)
  })
})

import { bookingNextAction } from './bookingNext.js'
describe('bookingNextAction', () => {
  const t = '2026-10-31'
  it('gives one tap for the next step', () => {
    expect(bookingNextAction({ status: 'ผ่านไฟแนนซ์รอจอง' }, t).key).toBe('print:contract')
    expect(bookingNextAction({ status: 'จัดไฟแนนซ์ก่อนจอง' }, t).key).toBe('finance')
    expect(bookingNextAction({ status: 'ซื้อสดรอเบิกรถ', vin: 'X' }, t).key).toBe('print:joborder')
    expect(bookingNextAction({ status: 'ซื้อสดรอเบิกรถ' }, t).key).toBe('edit')
    expect(bookingNextAction({ status: 'รอส่งมอบ', deliveryDate: '2026-11-01' }, t).key).toBe('print:delivery')
    expect(bookingNextAction({ status: 'รอส่งมอบ', deliveryDate: '2026-11-20' }, t).key).toBe('print:expense')
    expect(bookingNextAction({ status: 'รอรถ', deliveryDate: '2026-10-20' }, t).key).toBe('edit')
  })
  it('has nothing for finished or waiting bookings', () => {
    expect(bookingNextAction({ status: 'ส่งมอบแล้ว' }, t)).toBe(null)
    expect(bookingNextAction({ status: 'รอรถ' }, t)).toBe(null)
  })
})

it('ยอดจองคงค้างแต่รู้ผลไฟแนนซ์แล้ว → บอกขั้นต่อไปจริง (v1.0.2844)', () => {
  const t = '2026-10-31', b = x => ({ status: 'ยอดจองคงค้าง', bookingDate: '2026-10-20', ...x })
  expect(bookingNextStep(b({}), t).text).toMatch(/ซื้อสดหรือไฟแนนซ์/)
  expect(bookingNextStep(b({ finStatus: 'ซื้อสด' }), t).text).toMatch(/ลูกค้าซื้อสด/)
  expect(bookingNextStep(b({ finStatus: 'ผ่าน', financeCo: 'KTB' }), t).text).toMatch(/ไฟแนนซ์ KTB ผ่านแล้ว/)
  expect(bookingNextAction(b({ finStatus: 'ไม่ผ่าน' }), t).key).toBe('finance')
  expect(bookingNextStep(b({ finStatus: 'รอผล' }), t).tone).toBe('warning'); expect(bookingNextAction(b({ finStatus: 'รอผล' }), t)).toBeNull()
  expect(bookingNextAction(b({ finStatus: 'ผ่าน' }), t).key).toBe('print:contract')
})
