import { describe, it, expect } from 'vitest'
import { techFacts, techTrend, cameBack, spanText, NO_TECH } from './techFacts.js'
const J = [
  { id: 'a', jobNo: 'JOB-1', status: 'done', techName: 'เอก ', plate: '1กก 11', phone: '081-111-1111', createdAt: '2026-12-01', doneAt: '2026-12-03', labor: 500 },
  { id: 'b', jobNo: 'JOB-2', status: 'received', techName: 'บี', plate: '1กก11', createdAt: '2026-12-20', labor: 900 },
  { id: 'c', jobNo: 'JOB-3', status: 'delivered', techName: 'เอก', plate: '2ขข 22', createdAt: '2026-12-10', doneAt: '2026-12-10', labor: 300 },
  { id: 'd', jobNo: 'JOB-4', status: 'done', techName: '', plate: '', createdAt: '2026-11-10', doneAt: '2026-11-12' },
  { id: 'e', jobNo: 'JOB-5', status: 'done', techName: 'เอก', plate: '9', createdAt: '2026-12-01', doneAt: '2026-12-02', deleted: true },
]
const C = [{ kind: 'service', phone: '0811111111', csat: 4, date: '2026-12-05' }, { kind: 'delivery', phone: '0811111111', csat: 1, date: '2026-12-05' }, { kind: 'service', phone: '0811111111', csat: 2, date: '2027-03-05' }]
describe('ผลงานช่าง', () => {
  it('นับเฉพาะงานที่ปิดในเดือน เวลาที่ใช้ รถที่กลับมา และคะแนนงานบริการ', () => {
    const r = techFacts(J, C, '2026-12'), ek = r[0]
    expect(r.map(x => x.name)).toEqual(['เอก', 'บี'])
    expect(ek.closed.length).toBe(2); expect(ek.labor).toBe(800); expect(ek.avgDays).toBe(1); expect(ek.score).toBe(4)
    expect(ek.back.map(x => x.again.id)).toEqual(['b'])
    expect(r[1]).toMatchObject({ labor: 0, avgDays: null, score: null }); expect(r[1].open.length).toBe(1)
  })
  it('งานที่ไม่ได้ใส่ช่างแยกไว้ท้ายสุด และรถที่ไม่มีทะเบียนไม่เดาว่ากลับมา', () => {
    expect(techFacts(J, [], '2026-11').at(-1).name).toBe(NO_TECH)
    expect(cameBack(J[3], J)).toBe(null)
  })
  it('ย้อนหลัง 6 เดือนข้ามปีได้', () => {
    const t = techTrend(J, 'เอก', '2027-01'); expect(t[0].month).toBe('2026-08'); expect(t[4]).toEqual({ month: '2026-12', n: 2 })
    expect([spanText(null), spanText(0.2), spanText(2.34)]).toEqual(['—', 'เสร็จในวัน', '2.3 วัน'])
  })
})
