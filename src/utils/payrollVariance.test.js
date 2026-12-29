import { describe, it, expect } from 'vitest'
import { payrollVariance, varianceWhy } from './payrollVariance.js'
const net = s => (+s.base || 0) + (+s.ot || 0) + (+s.allowance || 0) - (+s.deduction || 0) - (+s.deductions || 0) - (+s.loan || 0) - (+s.ssf || 0) + (+s.reimburse || 0)

describe('payrollVariance', () => {
  const prev = [
    { staffId: 'a', status: 'paid', base: 20000, ot: 0, allowance: 5000, deduction: 0, ssf: 875 },
    { staffId: 'b', status: 'paid', base: 15000, ot: 1000, allowance: 0, deduction: 0, ssf: 750 },
    { staffId: 'c', status: 'pending', base: 15000, allowance: 0, ssf: 750 },
  ]
  it('flags big changes with the reasons, ignores small, paid and no-history rows', () => {
    const rows = [
      { id: 'a', name: 'เอ', status: 'pending', base: 20000, ot: 0, allowance: 15000, deduction: 0, ssf: 875 },
      { id: 'b', name: 'บี', status: 'pending', base: 15000, ot: 1500, allowance: 0, deduction: 0, ssf: 750 },
      { id: 'c', name: 'ซี', status: 'pending', base: 30000, ssf: 875 },
      { id: 'd', name: 'ดี', status: 'paid', base: 99999 },
    ]
    const v = payrollVariance(rows, prev, net)
    expect(v.map(x => x.id)).toEqual(['a'])
    expect(v[0].diff).toBe(10000)
    expect(varianceWhy(v[0])).toBe('ค่าคอม/เบี้ยเลี้ยง/โบนัส +10,000')
  })
  it('drop from leave deduction and loan shows minus reasons', () => {
    const v = payrollVariance([{ id: 'b', name: 'บี', base: 15000, ot: 0, deductions: 3000, loan: 2000, ssf: 750 }], prev, net)
    expect(v[0].diff).toBe(-6000)
    expect(varianceWhy(v[0])).toBe('หักวันลา/อื่นๆ −3,000 · หักเงินกู้ −2,000 · OT −1,000')
  })
})

it('bankFlags: เปลี่ยนเลขบัญชี ใช้ซ้ำกัน และไม่เดาเมื่อไม่มีของเดิม', async () => {
  const { bankFlags } = await import('./payrollVariance.js')
  const rows = [{ id: '1', name: 'ก' }, { id: '2', name: 'ข' }, { id: '3', name: 'ค' }, { id: '4', name: 'ง' }, { id: '5', name: 'จ', status: 'paid' }]
  const pii = { 1: { bankAccount: '123-4-56789-0' }, 2: { bankAccount: '555-5-55555-5' }, 3: { bankAccount: '5555555555' }, 4: { bankAccount: '999-9-99999-1' } }
  const prev = [{ staffId: '1', status: 'paid', bankTail: '1111' }, { staffId: '4', status: 'paid' }]
  expect(bankFlags(rows, prev, pii).map(x => x.why)).toEqual(['เลขบัญชีเปลี่ยนจากลงท้าย 1111 เป็น 7890', 'เลขบัญชีเดียวกับ ค', 'เลขบัญชีเดียวกับ ข'])
  expect(bankFlags(rows, [{ staffId: '1', status: 'paid', bankTail: '7890' }], { 1: pii[1] })).toEqual([])
})

it('runNotes: ไม่มีบัญชี จ่ายครั้งแรก เงินเดือนเปลี่ยน และไม่เดา', async () => {
  const { runNotes } = await import('./payrollVariance.js')
  const rows = [{ id: '1', name: 'ก', base: 20000 }, { id: '2', name: 'ข', base: 15500 }, { id: '3', name: 'ค', base: 0 }], prev = [{ staffId: '2', status: 'paid', base: 15000 }]
  expect(runNotes(rows, prev, { 2: { bankAccount: '1234567890' } }).map(x => x.why)).toEqual(['ยังไม่มีเลขบัญชี · จ่ายครั้งแรก เงินเดือน 20,000 ตรวจให้ตรงสัญญาจ้าง', 'เงินเดือนเปลี่ยนจาก 15,000 เป็น 15,500'])
  expect(runNotes(rows, [], null)).toEqual([])
})
