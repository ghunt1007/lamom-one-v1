import { describe, it, expect } from 'vitest'
import { cashOnHand, dropState, dropRisks } from './cashDrop.js'
const T = '2026-12-29', p = (day, amount, x = {}) => ({ id: day + amount, method: 'cash', amount, time: day + 'T05:00:00.000Z', ...x })
describe('เงินสดรอนำฝาก', () => {
  it('ยังไม่เคยฝาก ดูแค่ 7 วัน ไม่นับโอน', () => {
    const r = cashOnHand({ payments: [p('2026-12-10', 900), p('2026-12-27', 500), p('2026-12-29', 200), p('2026-12-29', 50, { method: 'transfer' })] }, T)
    expect(r.days.map(d => d.day)).toEqual(['2026-12-27', '2026-12-29']); expect(r.total).toBe(700); expect(r.age).toBe(2); expect(r.late).toBe(true)
  })
  it('ใช้ยอดที่นับได้จริงเมื่อปิดกะครบ แต่ถ้ารับเพิ่มหลังปิดกะใช้ยอดในระบบ', () => {
    const closes = [{ day: '2026-12-28', systemAmount: 500, countedAmount: 480, closedBy: 'กมล', closedAt: '2026-12-28T11:00:00Z' }]
    expect(cashOnHand({ payments: [p('2026-12-28', 500)], closes }, T)).toMatchObject({ total: 480, days: [{ by: 'กมล' }] })
    expect(cashOnHand({ payments: [p('2026-12-28', 500), p('2026-12-28', 100)], closes }, T).total).toBe(600)
  })
  it('หลังฝากแล้วเหลือเฉพาะเงินที่รับทีหลัง แม้เป็นวันเดียวกัน', () => {
    const drops = [{ id: 'd', amount: 500, savedAt: '2026-12-28T06:00:00.000Z' }]
    const r = cashOnHand({ payments: [p('2026-12-27', 300), p('2026-12-28', 200), p('2026-12-28', 90, { time: '2026-12-28T08:00:00.000Z' })], drops, isCar: x => x.amount === 90 }, T)
    expect(r.total).toBe(90); expect(r.car).toBe(90)
    expect(cashOnHand({ payments: [p('2026-12-28', 200)], drops: [{ ...drops[0], deleted: true }] }, T).total).toBe(200)
  })
  it('สถานะเข้าบัญชี และจุดเสี่ยง', () => {
    expect(dropState({ id: 'd' }, null)).toBe(''); expect(dropState({ id: 'd' }, [])).toBe('wait'); expect(dropState({ id: 'd' }, [{ matched: 'd' }])).toBe('in')
    const l = [{ id: '1', date: '2026-12-02', amount: 5, expected: 5, by: 'ก', countedBy: ['ก'], savedAt: '1' }, { id: '2', date: '2026-12-03', amount: 4, expected: 5, by: 'ข', countedBy: ['ก'], savedAt: '2' }]
    expect(dropRisks(l, '2026-12').same.map(d => d.id)).toEqual(['1']); expect(dropRisks(l, '2026-12').diff.map(d => d.id)).toEqual(['2'])
  })
})
describe('ลงบัญชี', () => {
  it('ย้ายเงินสดเข้าธนาคาร ไม่ลงส่วนที่เป็นค่ารถซ้ำ', async () => {
    const { journalOf } = await import('./journalBook.js')
    const rows = drops => JSON.stringify(journalOf({ drops }, { ym: '2026-12', today: T }))
    expect(rows([{ id: 'd', date: '2026-12-29', amount: 9500, car: 5000 }])).toContain('4500')
    expect(rows([{ id: 'd', date: '2026-12-29', amount: 5000, car: 5000 }])).not.toContain('5000')
  })
})
