import { describe, it, expect } from 'vitest'
import { newFreelanceCode, freelanceRate, freelanceStats, freelanceBoard, leadsOf, freelancerOf, findCustomersFor, maskAccount, payError, isFreelancer, isCustomerReferrer, payHistoryOf } from './freelance.js'
import { referrerTotals, referralOwed } from './publicLinks.js'

const fl = { id: 'f1', kind: 'freelance', name: 'สมชาย', code: 'FABC12', rate: 3000 }
const cust = [
  { id: 'c1', referralCode: 'fabc12', stage: 'delivered', createdAt: '2026-11-02T03:00:00Z', deliveredAt: '2026-12-10T03:00:00Z' },
  { id: 'c2', referralCode: 'FABC12', stage: 'booking', createdAt: '2026-12-05T03:00:00Z' },
  { id: 'c3', referralCode: 'FABC12', stage: 'lead', createdAt: '2026-12-20T03:00:00Z' },
  { id: 'c4', referralCode: 'FABC12', stage: 'lead', isLost: true, createdAt: '2026-12-21T03:00:00Z' },
  { id: 'c5', referralCode: 'RXXXX1', stage: 'delivered' },
  { id: 'c6', referralCode: 'FABC12', stage: 'delivered', deleted: true },
]

describe('freelance', () => {
  it('codes start with F and avoid taken ones', () => {
    let i = 0; const seq = [0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5]
    const r = () => seq[i++] ?? 0.1
    expect(newFreelanceCode(r, ['faaaaa'])).toBe('FSSSSS')
    expect(newFreelanceCode()).toMatch(/^F[A-Z2-9]{5}$/)
  })
  it('rate: unset or bad = 0', () => {
    expect(freelanceRate({ rate: 2500.4 })).toBe(2500)
    expect(freelanceRate({})).toBe(0)
    expect(freelanceRate({ rate: -5 })).toBe(0)
  })
  it('stats count leads, steps, month, money', () => {
    const st = freelanceStats({ ...fl, paid: 1000 }, cust, '2026-12')
    expect(st).toMatchObject({ leads: 4, leadsMonth: 3, open: 1, booked: 2, sold: 1, soldMonth: 1, earned: 3000, paid: 1000, owed: 2000, closeRate: 25, noRate: false })
  })
  it('no rate but sold → flag and no money', () => {
    const st = freelanceStats({ ...fl, rate: 0 }, cust)
    expect(st.earned).toBe(0); expect(st.noRate).toBe(true)
  })
  it('board skips customer referrers and sums', () => {
    const b = freelanceBoard([fl, { id: 'r', code: 'RXXXX1', name: 'ลูกค้า' }, { ...fl, id: 'f2', code: 'FZZZZZ', name: 'ข', status: 'paused' }], cust, '2026-12')
    expect(b.rows.map(r => r.fl.id)).toEqual(['f1', 'f2'])
    expect(b.active).toBe(1); expect(b.owed).toBe(3000); expect(b.soldMonth).toBe(1)
  })
  it('leadsOf / freelancerOf', () => {
    expect(leadsOf(fl, cust).map(c => c.id)).toEqual(['c4', 'c3', 'c2', 'c1'])
    expect(freelancerOf({ referralCode: 'fabc12' }, [fl])?.id).toBe('f1')
    expect(freelancerOf({ referralCode: 'RXXXX1' }, [fl])).toBe(null)
  })
  it('find customers by name or phone', () => {
    const list = [{ id: 'a', firstName: 'วิภา', phone: '0812345678' }, { id: 'b', firstName: 'มานะ', phone: '0899999999' }]
    expect(findCustomersFor('วิ', list).map(c => c.id)).toEqual(['a'])
    expect(findCustomersFor('5678', list).map(c => c.id)).toEqual(['a'])
    expect(findCustomersFor('ก', list)).toEqual([])
  })
  it('helpers', () => {
    expect(maskAccount('123-4-56789-0')).toBe('xxx-7890')
    expect(payError(0, 100)).toMatch(/มากกว่า 0/)
    expect(payError(200, 100)).toMatch(/ค้างจ่าย/)
    expect(payError(100, 100)).toBe('')
    expect(isFreelancer(fl)).toBe(true); expect(isCustomerReferrer(fl)).toBe(false); expect(isCustomerReferrer({ code: 'R1' })).toBe(true)
    expect(payHistoryOf({ payHistory: [{ at: '2026-01-01', amount: 5 }, { at: '2026-02-01', amount: 6 }, { amount: 0 }] }).map(p => p.amount)).toEqual([6, 5])
  })
  it('referrerTotals uses freelancer rate (unset = 0), customer referrers keep 5000', () => {
    expect(referrerTotals({ kind: 'freelance', rate: 3000 }, { sold: 2 }).commission).toBe(6000)
    expect(referrerTotals({ kind: 'freelance' }, { sold: 2 }).commission).toBe(0)
    expect(referrerTotals({}, { sold: 1 }).commission).toBe(5000)
    expect(referralOwed([fl], cust).total).toBe(3000)
  })
})

import { referrerPayRows } from './freelance.js'
import { opexEntries } from './opex.js'
describe('freelancer pays as expense', () => {
  it('rows → opex partner category in pay month', () => {
    const rows = referrerPayRows([{ id: 'f1', kind: 'freelance', name: 'สมชาย', payHistory: [{ at: '2026-12-05T03:00:00Z', amount: 3000 }, { at: '2026-11-30T20:00:00Z', amount: 2000 }] }, { id: 'x', deleted: true, payHistory: [{ at: '2026-12-01', amount: 9 }] }])
    expect(rows).toHaveLength(2)
    const e = opexEntries([], [], rows)
    expect(e.map(x => [x.month, x.cat, x.amt])).toEqual([['2026-12', 'partner', 3000], ['2026-12', 'partner', 2000]])
    expect(e[0].who).toBe('ฟรีแลนซ์ สมชาย')
  })
})
