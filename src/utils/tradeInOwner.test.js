import { describe, it, expect } from 'vitest'
import { visibleTradeIns, clashWho } from './tradeInOwner.js'
import { lineOpsAnswer } from '../../workers/lineOps.js'

const customers = [
  { id: 'a', firstName: 'สมชาย', lastName: 'ใจดี', assignedTo: 'วิภา' },
  { id: 'b', firstName: 'มานะ', lastName: 'ขยัน', assignedTo: 'เอก' },
  { id: 'c', firstName: 'ไม่มี', lastName: 'ผู้ดูแล' },
  { id: 'd', firstName: 'มานะ', lastName: 'ขยัน', assignedTo: 'วิภา', deleted: true },
]
const rows = [
  { id: 1, customer: 'คุณสมชาย ใจดี', customerId: 'a', status: 'offered' },
  { id: 2, customer: 'มานะ ขยัน', customerId: 'b', status: 'offered' },
  { id: 3, customer: 'นายมานะ  ขยัน', status: 'offered' },
  { id: 4, customer: 'พิมพ์เอง', status: 'offered' },
  { id: 5, customer: 'ไม่มี ผู้ดูแล', customerId: 'c', status: 'offered' },
]
const see = c => !c.assignedTo || c.assignedTo === 'วิภา'

describe('visibleTradeIns', () => {
  it('hides cars of other sellers\' customers, by id or typed name', () => {
    expect(visibleTradeIns(rows, customers, see).map(r => r.id)).toEqual([1, 4, 5])
  })
  it('managers see everything', () => {
    expect(visibleTradeIns(rows, customers, () => true)).toHaveLength(5)
    expect(visibleTradeIns(rows, [], see)).toHaveLength(5)
  })
  it('LINE answers a seller without the other seller\'s customer', () => {
    const mine = (r, who) => r?.[who] === 'วิภา'
    const t = lineOpsAnswer('tradein', {}, { trade_ins: rows, customers }, '2026-12-23', mine)
    expect(t).toContain('สมชาย')
    expect(t).not.toContain('มานะ')
    expect(lineOpsAnswer('tradein', {}, { trade_ins: rows, customers }, '2026-12-23', () => true)).toContain('มานะ')
  })
})

describe('clashWho', () => {
  it('names the seller, not the customer, for someone else\'s slot', () => {
    const x = { customerName: 'มานะ ขยัน', staff: 'เอก' }
    expect(clashWho(x, true)).toBe('มานะ ขยัน')
    expect(clashWho(x, false)).toBe('ลูกค้าของเอก')
    expect(clashWho({ customerName: 'มานะ' }, false)).toBe('ลูกค้าอื่น')
  })
})
