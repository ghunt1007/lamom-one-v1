import { describe, it, expect } from 'vitest'
import { overallOf, reviewPeriods, quarterOf, attendanceFacts, reviewRows, periodRange } from './staffReview.js'
import { nextStep, sortJobs } from './pickupFlow.js'

describe('ประเมินผลงาน', () => {
  it('คะแนนรวม 50/30/20 และงวดไม่มีอนาคต', () => {
    expect(overallOf({ kpiScore: 90, behaviorScore: 80, attendanceScore: 100 })).toEqual({ overall: 89, rating: 4 })
    expect(quarterOf('2026-12-29')).toBe('Q4/2026')
    expect(reviewPeriods('2026-05-02').slice(0, 5)).toEqual(['ประจำปี 2026', 'Q2/2026', 'Q1/2026', 'ประจำปี 2025', 'Q4/2025'])
    expect(periodRange('Q4/2026')).toEqual({ from: '2026-10-01', to: '2026-12-31' })
  })
  it('ลงเวลา: วันลาไม่ถูกหัก และไม่มีข้อมูล = ไม่มีตัวเลข', () => {
    const s = { id: 's1', firstName: 'วิภา', lastName: 'ก' }
    const rows = [['2026-10-01', 'present'], ['2026-10-02', 'late'], ['2026-10-03', 'leave'], ['2026-09-30', 'absent']].map(([date, status]) => ({ staffId: 's1', date, status }))
    expect(attendanceFacts(rows, s, 'Q4/2026')).toMatchObject({ days: 2, present: 1, late: 1, leave: 1, pct: 50 })
    expect(attendanceFacts(rows, s, 'Q1/2026')).toBeNull()
  })
  it('ขึ้นคนที่ยังไม่ประเมินก่อน คนลาออกไม่ขึ้น ผลเก่าที่ชื่อไม่ตรงไม่หาย', () => {
    const staff = [{ id: 's1', firstName: 'วิภา', lastName: 'ก' }, { id: 's2', firstName: 'กมล', lastName: 'ข', nickname: 'โอ๋' }, { id: 's3', firstName: 'เก่า', lastName: 'ค', status: 'inactive' }]
    const reviews = [{ id: 'r1', name: 'วิภา ก', period: 'Q4/2026', overallScore: 80 }, { id: 'r2', name: 'พี่ต้น', period: 'Q4/2026', overallScore: 70 }, { id: 'r3', name: 'กมล ข', period: 'Q3/2026', overallScore: 70 }]
    const rows = reviewRows({ staff, reviews, sold: [{ salesName: 'โอ๋', date: '2026-11-01' }], period: 'Q4/2026' })
    expect(rows.map(r => [r.name, !!r.review])).toEqual([['กมล ข', false], ['วิภา ก', true], ['พี่ต้น', true]])
    expect(rows[0].cars).toBe(1)
  })
  it('ตัวเลขจริงนับเฉพาะงวดนั้น', () => {
    const [r] = reviewRows({ staff: [{ id: 's2', firstName: 'กมล', lastName: 'ข' }], period: 'Q4/2026',
      customers: [{ assignedTo: 'กมล', createdAt: '2026-10-05' }, { assignedTo: 'กมล ข', createdAt: '2026-01-05' }],
      jobs: [{ techName: 'กมล ข', status: 'done', doneAt: '2026-12-01' }, { techName: 'กมล ข', status: 'repair', createdAt: '2026-12-01' }],
      voice: [{ salesperson: 'กมล ข', score: 4, date: '2026-11-01' }, { salesperson: 'กมล ข', score: 5, date: '2026-11-02' }] })
    expect([r.leads, r.jobs, r.stars]).toEqual([1, 1, { n: 2, avg: 4.5 }])
  })
})
describe('รับ-ส่งรถ', () => {
  it('ขั้นตอนต่างกันตามประเภทงาน', () => {
    expect(nextStep({ type: 'pickup', status: 'picked' })).toBe('completed')
    expect(nextStep({ type: 'delivery', status: 'scheduled' })).toBe('returning')
    expect(nextStep({ type: 'both', status: 'picked' })).toBe('servicing')
    expect(nextStep({ type: 'delivery', status: 'picked' })).toBe('servicing') // งานเก่าที่เดินครบทุกขั้น
    expect(nextStep({ type: 'pickup', status: 'completed' })).toBeNull()
  })
  it('งานเลยวันนัดขึ้นก่อน จบแล้วอยู่ท้าย', () => {
    const rows = [['a', '2026-12-30', 'scheduled'], ['b', '2026-12-29', 'completed'], ['c', '2026-12-28', 'enroute'], ['d', '2026-12-29', 'scheduled']].map(([id, scheduledAt, status]) => ({ id, scheduledAt, status }))
    expect(sortJobs(rows, '2026-12-29', s => s.slice(0, 10)).map(r => r.id)).toEqual(['c', 'd', 'a', 'b'])
  })
})
