import { describe, it, expect } from 'vitest'
import { approvedDiscountFor } from './quoteLineCmd.js'
import { latestNegFor } from './customerSalesLines.js'
const negs = [
  { id: 'n1', customer: 'วิภา ทดสอบ', customerId: 'c1', phone: '0812345678', status: 'approved', discount: 30000, date: '2026-12-05', model: 'Deepal S07' },
  { id: 'n2', customer: 'วิภา อื่น', customerId: 'c2', status: 'approved', discount: 50000, date: '2026-12-06', model: 'Deepal S07' },
  { id: 'n3', customer: 'สมชาย', status: 'approved', discount: 10000, date: '2026-12-06' },
]
describe('v1.0.1992 discount matching by customer link', () => {
  it('approvedDiscountFor', () => {
    expect(approvedDiscountFor(negs, { name: 'วิภา', customerId: 'c1', today: '2026-12-07' }).id).toBe('n1')
    expect(approvedDiscountFor(negs, { name: 'วิภา', today: '2026-12-07' }).id).toBe('n2')
    expect(approvedDiscountFor(negs, { name: 'x', phone: '081-234-5678', today: '2026-12-07' }).id).toBe('n1')
    expect(approvedDiscountFor(negs, { name: 'สมชาย', customerId: 'c9', today: '2026-12-07' }).id).toBe('n3')
  })
  it('latestNegFor', () => {
    expect(latestNegFor(negs, { id: 'c1', firstName: 'วิภา' }, '2026-12-07').id).toBe('n1')
    expect(latestNegFor(negs, { id: 'c2', firstName: 'วิภา' }, '2026-12-07').id).toBe('n2')
    expect(latestNegFor(negs, { firstName: 'สมชาย' }, '2026-12-07').id).toBe('n3')
  })
})

import { approvedNoQuote } from './quoteLineCmd.js'
describe('v1.0.1993 approvedNoQuote by link', () => {
  it('same first name but other customer still needs a quote', () => {
    const ng = [{ customer: 'วิภา ก', customerId: 'c1', status: 'approved', date: '2026-12-05', discount: 1, sales: 'เอ' }]
    expect(approvedNoQuote(ng, [{ customerName: 'วิภา ข', customerId: 'c2', createdDate: '2026-12-06', status: 'sent' }], '2026-12-07').length).toBe(1)
    expect(approvedNoQuote(ng, [{ customerName: 'วิภา ก', customerId: 'c1', createdDate: '2026-12-06', status: 'sent' }], '2026-12-07').length).toBe(0)
    expect(approvedNoQuote([{ customer: 'สมชาย', status: 'approved', date: '2026-12-05' }], [{ customerName: 'สมชาย', createdDate: '2026-12-06' }], '2026-12-07').length).toBe(0)
  })
})

import { buildManualFollowup } from './customerFollowups.js'
describe('buildManualFollowup time (v1.0.2002)', () => {
  it('keeps valid time only', () => {
    expect(buildManualFollowup({ id: 'c' }, { dueDate: '2026-12-08', time: '14:00' }).time).toBe('14:00')
    expect(buildManualFollowup({ id: 'c' }, { dueDate: '2026-12-08', time: '' }).time).toBeUndefined()
    expect(buildManualFollowup({ id: 'c' }, { dueDate: '2026-12-08', time: 'x' }).time).toBeUndefined()
  })
})

import { parseLamiCommand } from './lamiCommands.js'
describe('LAMI name + ร้อน (v1.0.2013)', () => {
  const cs = [{ id: 'c1', firstName: 'วิภา', lastName: 'ใจดี', phone: '0800000001', stage: 'lead' }]
  it('sets temperature', () => {
    expect(parseLamiCommand('วิภาร้อน', cs, '2026-12-07')[0]).toMatchObject({ kind: 'temp', temp: 'hot' })
    expect(parseLamiCommand('อากาศร้อน', cs, '2026-12-07')).toEqual([])
  })
})

describe('LAMI ไม่ว่าง/จะมาโชว์รูม (v1.0.2026)', async () => {
  const { parseLamiCommand } = await import('./lamiCommands.js')
  const cs = [{ id: 'C1', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0800000001' }]
  it('follow-up cards', () => {
    expect(parseLamiCommand('วิภาไม่ว่าง โทรใหม่พรุ่งนี้', cs, '2026-12-07')[0]).toMatchObject({ kind: 'fu', dueDate: '2026-12-08', type: 'call' })
    expect(parseLamiCommand('วิภาจะมาโชว์รูมพรุ่งนี้ 10 โมง', cs, '2026-12-07')[0]).toMatchObject({ kind: 'fu', time: '10:00', type: 'visit' })
  })
})

describe('LAMI log + interest (v1.0.2030)', async () => {
  const { parseLamiCommand } = await import('./lamiCommands.js')
  const cs = [{ id: 'C1', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0800000001', interestedModel: 'S05' }]
  it('adds model card', () => {
    expect(parseLamiCommand('โทรแล้ว วิภา สนใจ S07 นัดพรุ่งนี้ บ่าย 2', cs, '2026-12-07')).toMatchObject([{ kind: 'log', facts: { model: 'S07' } }]) // (v1.0.2912) การ์ดเดียว กดครั้งเดียว
    expect(parseLamiCommand('โทรหาวิภาแล้ว สนใจมาก', cs, '2026-12-07').map(x => x.kind)).toEqual(['log'])
  })
})

describe('LAMI story follow-up (v1.0.2037)', async () => {
  const { parseLamiCommand } = await import('./lamiCommands.js')
  const cs = [{ id: 'C1', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0800000001' }]
  it('cards', () => {
    expect(parseLamiCommand('วิภาจะโอนจองพรุ่งนี้', cs, '2026-12-07')[0]).toMatchObject({ kind: 'fu', dueDate: '2026-12-08' })
    expect(parseLamiCommand('วิภาจะตัดสินใจสิ้นเดือน', cs, '2026-12-07')[0]).toMatchObject({ kind: 'fu', dueDate: '2026-12-31' })
  })
})

describe('LAMI inbound + เปลี่ยนใจ (v1.0.2044)', async () => {
  const { parseLamiCommand } = await import('./lamiCommands.js')
  const cs = [{ id: 'C1', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0800000001', interestedModel: 'S05' }]
  it('cards', () => {
    expect(parseLamiCommand('วิภาโทรมาถามราคา S07', cs, '2026-12-07')).toMatchObject([{ kind: 'log', facts: { model: 'S07' } }])
    expect(parseLamiCommand('วิภาเปลี่ยนใจไป S07', cs, '2026-12-07').map(x => x.kind)).toEqual(['model'])
    expect(parseLamiCommand('วิภาจะมาดูรถพรุ่งนี้', cs, '2026-12-07').map(x => x.kind)).toEqual(['fu'])
  })
})
