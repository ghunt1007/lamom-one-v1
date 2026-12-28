import { describe, it, expect } from 'vitest'
import { challengeView, salesScores } from './challenge.js'

const c = { type: 'sales', status: 'active', target: 2, startDate: '2026-12-01', endDate: '2026-12-15', participants: [{ name: 'กมล  ใจดี' }, { name: 'สมชาย ดี' }] }
const sales = [
  { salesName: 'สมชาย ดี', delivered: true, soldDate: '2026-12-01' }, { salesName: 'สมชาย ดี', delivered: true, soldDate: '2026-12-15' }, { salesName: 'สมชาย ดี', delivered: true, soldDate: '2026-11-30' },
  { salesName: 'กมล ใจดี', delivered: true, soldDate: '2026-12-16' }, { salesName: 'กมล ใจดี', delivered: false, soldDate: '' }, { salesName: 'กมล ใจดี', delivered: true, soldDate: '2026-12-05' },
]
describe('3295 ภารกิจแข่งยอดขาย', () => {
  it('นับเฉพาะรถที่ขายในช่วงแข่ง รวมวันแรกและวันสุดท้าย', () => expect(salesScores(c, sales).map(p => p.progress)).toEqual([1, 2]))
  it('เรียงอันดับ บอกผู้ชนะ และช่วงเวลา', () => {
    const v = challengeView(c, sales, '2026-12-10')
    expect([v.phase, v.people[0].name, v.winners.length]).toEqual(['on', 'สมชาย ดี', 1])
    expect(challengeView(c, sales, '2026-12-16').phase).toBe('over')
    expect(challengeView(c, sales, '2026-11-20').phase).toBe('before')
  })
  it('สรุปผลแล้วใช้คะแนนที่บันทึกไว้ ไม่นับใหม่', () => {
    const v = challengeView({ ...c, status: 'completed', participants: [{ name: 'กมล ใจดี', progress: 9 }] }, sales, '2027-01-01')
    expect([v.phase, v.people[0].progress]).toEqual(['done', 9])
  })
  it('งานเก่าที่ไม่มีวันเริ่ม ใช้วันที่สร้าง', () => expect(salesScores({ ...c, startDate: '', createdAt: '2026-12-10T03:00:00.000Z' }, sales).map(p => p.progress)).toEqual([0, 1]))
})
