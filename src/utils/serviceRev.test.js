import { describe, it, expect } from 'vitest'
import { closedIn, closedDay, serviceRevenue, serviceSplit } from './serviceRev.js'
import { serviceRevAnswer } from './opsQuestions.js'

const jobs = [
  { status: 'done', labor: 1000, partsCost: 500, createdAt: '2026-11-28', doneAt: '2026-12-02', updatedAt: '2027-01-05' },
  { status: 'delivered', labor: 700, createdAt: '2026-12-01', updatedAt: '2026-12-03' },
  { status: 'in_progress', labor: 9999, createdAt: '2026-12-01' },
  { status: 'done', labor: 9999, createdAt: '2026-12-01', deleted: true },
]
describe('service revenue: closed jobs, in the month the repair finished', () => {
  it('ignores open and deleted jobs and later edits', () => {
    expect(closedIn(jobs, '2026-12')).toHaveLength(2)
    expect(serviceRevenue(closedIn(jobs, '2026-12'))).toBe(2200)
    expect(closedIn(jobs, '2027-01')).toHaveLength(0)
  })
  it('uses the Thai day', () => expect(closedDay({ doneAt: '2026-11-30T18:00:00Z' })).toBe('2026-12-01'))
  it('LAMI gives the same figure as the pages', () => expect(serviceRevAnswer(jobs, { today: '2026-12-28' }).text).toContain('2,200'))
})

it('แยกค่าแรง กำไรอะไหล่ และอะไหล่ที่ยังไม่รู้ต้นทุน', () => {
  expect(serviceSplit([{ labor: 1000, parts: [{ name: 'กรอง', qty: 2, price: 300, cost: 200 }, { name: 'น้ำยา', qty: 1, price: 150 }] }, { labor: 500, partsCost: 400 }]))
    .toEqual({ jobs: 2, labor: 1500, parts: 1150, partsGross: 200, blind: 550 })
})

import { serviceCover } from './serviceRev.js'
describe('v1.0.3368 งานซ่อมจ่ายค่าใช้จ่ายร้านได้กี่ %', () => {
  it('คิดจากค่าแรงและกำไรอะไหล่ที่รู้ต้นทุน', () => {
    expect(serviceCover({ labor: 300, partsGross: 100, blind: 50 }, 1000)).toEqual({ got: 400, opex: 1000, pct: 40, atLeast: true })
    expect(serviceCover({ labor: 300, partsGross: 0, blind: 0 }, 0)).toBeNull(); expect(serviceCover(null, 9)).toBeNull()
  })
})
