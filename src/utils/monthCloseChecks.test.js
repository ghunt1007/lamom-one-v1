import { describe, it, expect } from 'vitest'
import { monthCloseChecks } from './monthCloseChecks.js'

describe('monthCloseChecks', () => {
  it('reads payroll, pending claims and filed taxes', () => {
    const r = monthCloseChecks({ month: '2026-11', payroll: [{ month: '2026-11', status: 'paid' }, { month: '2026-11', status: 'pending' }], claims: [{ status: 'pending', date: '2026-11-03' }, { status: 'pending', date: '2026-12-01' }], done: ['pnd1-2026-11', 'pp30-2026-11'] })
    const by = Object.fromEntries(r.items.map(x => [x.key, x]))
    expect(by.payroll).toMatchObject({ ok: false, detail: 'จ่ายแล้ว 1/2 คน' })
    expect(by.claims).toMatchObject({ ok: false, detail: 'ค้าง 1 ใบ' })
    expect(by.pnd1.ok).toBe(true); expect(by.pnd3.ok).toBe(false); expect(by.pp30.ok).toBe(true)
    expect(r.okCount).toBe(2)
  })
  it('งานค้างก่อนตัดยอด เฉพาะชุดที่อ่านได้', () => {
    const by = Object.fromEntries(monthCloseChecks({ month: '2026-11', jobs: [{ status: 'repairing', createdAt: '2026-11-03' }, { status: 'done', createdAt: '2026-11-03' }, { status: 'waiting', createdAt: '2026-12-03' }],
      pos: [{ status: 'received', requestDate: '2026-11-02' }, { status: 'received', requestDate: '2026-11-02', billAmount: 5 }, { status: 'received', requestDate: '2026-12-02' }], bank: [{ date: '2026-11-05', matched: 'x' }, { date: '2026-11-06' }] }).items.map(x => [x.key, x]))
    expect(by.jobs.detail).toContain('ค้าง 1 ใบ'); expect(by.nobill.detail).toContain('1 ใบ'); expect(by.bank).toMatchObject({ ok: false, detail: 'ยังไม่จับคู่ 1 จาก 2 รายการ' })
    expect(monthCloseChecks({ month: '2026-11', bank: [] }).items.find(x => x.key === 'bank').ok).toBe(false); expect(monthCloseChecks({ month: '2026-11' }).items.some(x => x.key === 'jobs')).toBe(false)
  })
  it('no payroll yet is not ok', () => {
    expect(monthCloseChecks({ month: '2026-11' }).items[0]).toMatchObject({ ok: false, detail: 'ยังไม่ได้บันทึกเงินเดือนเดือนนี้' })
  })
})
