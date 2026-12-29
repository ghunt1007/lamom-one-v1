import { describe, it, expect } from 'vitest'
import { moneyRows, likelyDoubles, profitOf, isCarMoney } from './moneyBook.js'

const D = {
  sales: [
    { id: 'a', delivered: true, date: '2026-12-05', model: 'S05', salePrice: 1000000, cost: 900000 },
    { id: 'b', delivered: false, date: '2026-12-06', salePrice: 800000, cost: 700000 },
    { id: 'c', delivered: true, date: '2026-11-20', salePrice: 700000 },
  ],
  payments: [
    { id: 'p1', time: '2026-12-01T18:30:00.000Z', desc: 'ค่าล้างรถ', customer: 'วิชัย', amount: 250 },
    { id: 'p2', time: '2026-12-02T03:00:00.000Z', desc: 'เงินดาวน์ S05', amount: 200000 },
    { id: 'p3', time: '2026-12-03T03:00:00.000Z', src: 'job:j1', desc: 'JC-1', amount: 3000 },
    { id: 'p4', time: '2026-12-03T03:00:00.000Z', desc: 'ลบแล้ว', amount: 9, deleted: true },
  ],
  jobs: [{ id: 'j1', status: 'done', doneAt: '2026-12-03', total: 3000 }],
  claims: [{ status: 'approved', date: '2026-12-10', cat: 'fuel', amount: 500, staffName: 'วิภา' }, { status: 'pending', date: '2026-12-10', cat: 'fuel', amount: 999 }],
  bills: [], partners: [], petty: [],
  payroll: [{ month: '2026-12', status: 'paid', base: 20000, ot: 0, allowance: 0, ssf: 875, paidAt: '2026-12-25T03:00:00.000Z' }],
  manual: [{ id: 'm1', type: 'expense', cat: 'rent', desc: 'ค่าเช่า', date: '2026-12-01', amount: 40000 }, { id: 'm2', type: 'expense', cat: 'salary', desc: 'เงินเดือน', date: '2026-12-28', amount: 20875 }],
}

describe('บัญชีเงินเข้าออก', () => {
  const rows = moneyRows(D, '2026-12-31'), dec = rows.filter(r => r.date.startsWith('2026-12')), sum = t => dec.filter(r => r.type === t).reduce((a, r) => a + r.amount, 0)
  it('ดึงทุกแหล่ง เงินดาวน์ไม่นับซ้ำกับราคารถ', () => {
    expect(sum('income')).toBe(1000000 + 250 + 3000)
    expect(sum('expense')).toBe(900000 + 500 + 20875 + 40000 + 20875)
    expect(rows.find(r => r.id === 'CF-P-p1')).toMatchObject({ date: '2026-12-02', cat: 'service' })
    expect(rows.find(r => r.id === 'CF-S-2026-12-25').cat).toBe('salary')
  })
  it('จับรายการที่กรอกเองซ้ำกับที่ระบบดึงมา', () => {
    expect(likelyDoubles(rows).map(r => r.id)).toEqual(['m2'])
  })
  it('(v1.0.3387) เงินกู้พนักงานและมัดจำเข้าบัญชีเงิน แต่ไม่แตะกำไร', () => {
    const X = { payroll: [{ id: 'p', status: 'paid', month: '2027-01', paidAt: '2027-01-31', base: 20000, loan: 5000, staffName: 'เอ' }], loans: [{ id: 'l', staff: 'เอ', amount: 5000, paidOutAt: '2026-12-30' }, { id: 'w', amount: 9, status: 'approved' }], deposits: [{ id: 'd', date: '2026-12-01', amount: 3000, status: 'refunded', refundDate: '2026-12-09' }] }
    const net = moneyRows(X, '2027-02-01').reduce((a, r) => a + (r.type === 'income' ? r.amount : -r.amount), 0)
    expect(net).toBe(-20000)
    expect(moneyRows(X, '2027-02-01').find(r => r.cat === 'staff_loan')).toMatchObject({ date: '2026-12-30', amount: 5000 })
    expect(profitOf(X, '2026-12').opex).toBe(0)
  })
  it('แยกเงินค่ารถออกจากเงินอื่น', () => {
    expect(isCarMoney({ desc: 'เงินจอง S07' })).toBe(true)
    expect(isCarMoney({ desc: 'ค่าเช่า รถยนต์ 3 คัน' })).toBe(false)
    expect(isCarMoney({ desc: 'ฟิล์ม' })).toBe(false)
  })
  it('กำไรของเดือน และเดือนที่ยังไม่รู้ต้นทุนไม่เดากำไร', () => {
    expect(profitOf(D, '2026-12')).toMatchObject({ cars: 1, revenue: 1000000, cogs: 900000, opex: 40500, wages: 20875, gross: 100000, net: 38625 })
    expect(profitOf(D, '2026-11')).toMatchObject({ cars: 1, gap: 1, blind: true, net: null })
  })
})
