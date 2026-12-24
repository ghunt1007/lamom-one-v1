import { it, expect } from 'vitest'
import { custIncomeAsk, custIncomeAnswer } from './custIncome.js'

it('ถามลูกค้าตามรายได้', () => {
  expect(custIncomeAsk('ลูกค้าคนไหนเงินเดือนเกิน 50000')).toEqual({ kind: 'custincome', m: 'income', min: 50000, max: 0 })
  expect(custIncomeAsk('ใครรายได้ 5 หมื่นขึ้นไปบ้าง')).toEqual({ kind: 'custincome', m: 'income', min: 50000, max: 0 })
  expect(custIncomeAsk('ลูกค้าที่รายได้ไม่ถึง 20,000')).toEqual({ kind: 'custincome', m: 'income', min: 0, max: 20000 })
  expect(custIncomeAsk('มีใครผ่อนไหวเดือนละ 15000')).toEqual({ kind: 'custincome', m: 'pay', pay: 15000 })
  for (const q of ['ใครรายได้', 'วิภาผ่อนได้เดือนละ 8000', 'ใครผ่อนไหว', 'ลูกค้างบ 8 แสน', 'รายได้เดือนนี้', 'ใครผ่อนได้ 84 งวด']) expect(custIncomeAsk(q), q).toBe(null)
})
it('คำตอบ', () => {
  const cs = [{ firstName: 'ก', monthlyIncome: '60,000', monthlyDebt: 12000 }, { firstName: 'ข', monthlyIncome: 30000 }, { firstName: 'ค' }, { firstName: 'ง', monthlyIncome: 90000, bookingId: 'x' }]
  const a = custIncomeAnswer(cs, { m: 'income', min: 50000 }); expect(a.n).toBe(1); expect(a.text).toContain('อีก 1 คนยังไม่รู้รายได้')
  expect(custIncomeAnswer(cs, { m: 'pay', pay: 12000 })).toMatchObject({ n: 2 }); expect(custIncomeAnswer(cs, { m: 'pay', pay: 13000 }).n).toBe(0)
})
