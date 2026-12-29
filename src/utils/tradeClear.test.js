import { describe, it, expect } from 'vitest'
import { tradeTodo, unpaidPayoffs, payoffBills, heldDays } from './tradeClear.js'
import { controlPoints } from './controlPoints.js'

const T = '2026-12-29', t = x => ({ status: 'received', outstandingLoan: 100000, receivedDate: '2026-12-20', plate: 'กข 1', ...x })
describe('เคลียร์รถเทิร์น', () => {
  it('อะไรยังไม่ได้ทำ', () => {
    expect(tradeTodo(t())).toEqual(['payoff', 'book', 'transfer'])
    expect(tradeTodo(t({ outstandingLoan: 0, bookDate: T }))).toEqual(['transfer'])
    expect(tradeTodo(t({ payoffPaidDate: T, bookDate: T, transferDate: T }))).toEqual([])
    expect(tradeTodo(t({ status: 'accepted' }))).toEqual([])
    expect(tradeTodo(t({ receivedDate: '' }))).toEqual(['payoff'])
    expect(tradeTodo(t({ receivedDate: '', outstandingLoan: 0 }))).toEqual([])
    expect(heldDays(t(), T)).toBe(9)
  })
  it('รถที่ขายต่อแล้วแต่ยังไม่ปิดหนี้ขึ้นก่อน และเป็นเงินที่ต้องจ่าย', () => {
    const rows = [t({ id: 'a', receivedDate: '2026-12-01' }), t({ id: 'b', status: 'sold', payoffUntil: '2026-12-31' }), t({ id: 'c', receivedDate: '' })]
    expect(unpaidPayoffs(rows, T).map(x => x.id)).toEqual(['b', 'a', 'c'])
    expect(payoffBills(rows, T).map(b => [b.due, b.amt])).toEqual([['2026-12-31', 100000], ['2026-12-01', 100000]])
    expect(controlPoints({ trades: rows }, '2026-12', T).find(x => x.key === 'payoff').n).toBe(3)
  })
})
