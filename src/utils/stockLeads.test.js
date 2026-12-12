import { describe, it, expect } from 'vitest'
import { leadsForCar, leadCountByModel } from './stockLeads.js'

const car = { brand: 'DEEPAL', model: 'S07', color: 'ขาว' }
const cs = [
  { id: 1, stage: 'lead', interestedModel: 'Deepal S07', temperature: 'cold' },
  { id: 2, stage: 'pp', interestedModel: 'S07', temperature: 'hot' },
  { id: 3, stage: 'pp', interestedModel: 'S07', temperature: 'warm', interestedColor: 'ขาว' },
  { id: 4, stage: 'booking', interestedModel: 'S07' },
  { id: 5, stage: 'lead', interestedModel: 'S07', isLost: true },
  { id: 6, stage: 'lead', interestedModel: 'L07' },
  { id: 7, stage: 'lead', interestedModel: 'S07', deleted: true },
  null,
]
describe('stock ↔ interested leads', () => {
  it('matches open leads by model key, colour match first then temperature', () => {
    expect(leadsForCar(car, cs).map(x => x.c.id)).toEqual([3, 2, 1])
  })
  it('counts per model', () => {
    const m = leadCountByModel(cs)
    expect(m.get('s07')).toBe(3)
    expect(m.get('l07')).toBe(1)
  })
  it('no model → none', () => { expect(leadsForCar({ brand: 'DEEPAL' }, cs)).toEqual([]) })
})

import { newArrivalLeadLine } from './stockLeads.js'
describe('newArrivalLeadLine (v1.0.1799)', () => {
  const veh = [
    { model: 'DEEPAL S07', status: 'available', arrivedAt: '2026-12-04' },
    { model: 'DEEPAL S07', status: 'available', arrivedAt: '2026-12-05' },
    { model: 'DEEPAL L07', status: 'available', arrivedAt: '2026-11-01' },
  ]
  const cus = [
    { stage: 'lead', interestedModel: 'S07', assignedTo: 'เอ', firstName: 'สมชาย', temperature: 'hot' },
    { stage: 'pp', interestedModel: 'DEEPAL S07', assignedTo: 'เอ', firstName: 'สมหญิง', temperature: 'cold' },
    { stage: 'lead', interestedModel: 'S07', assignedTo: 'บี', firstName: 'คนอื่น' },
    { stage: 'lead', interestedModel: 'L07', assignedTo: 'เอ', firstName: 'เก่า' },
  ]
  it('lists my leads for fresh arrivals, hot first', () => {
    const s = newArrivalLeadLine(veh, cus, 'เอ', '2026-12-06')
    expect(s).toContain('เข้า 2 คัน')
    expect(s).toContain('สมชาย🔥, สมหญิง')
    expect(s).not.toContain('คนอื่น')
    expect(s).not.toContain('เก่า')
  })
  it('empty when no match', () => {
    expect(newArrivalLeadLine(veh, cus, 'ซี', '2026-12-06')).toBe('')
    expect(newArrivalLeadLine(veh, cus, 'เอ', '2026-12-20')).toBe('')
  })
})

import { newArrivalLeadRows } from './stockLeads.js'
describe('newArrivalLeadRows (v1.0.1800)', () => {
  it('rows for open leads matching fresh arrivals', () => {
    const r = newArrivalLeadRows([{ model: 'DEEPAL S07', color: 'ขาว', status: 'available', arrivedAt: '2026-12-05' }],
      [{ stage: 'lead', interestedModel: 'S07', temperature: 'cold' }, { stage: 'lead', interestedModel: 'S07', temperature: 'hot' }, { stage: 'booked', interestedModel: 'S07' }], '2026-12-06')
    expect(r.length).toBe(2)
    expect(r[0].c.temperature).toBe('hot')
    expect(r[0].colors).toEqual(['ขาว'])
  })
})

import { newArrivalMessage } from './stockLeads.js'
describe('newArrivalMessage (v1.0.1806)', () => {
  it('drafts a polite message', () => {
    const m = newArrivalMessage({ c: { firstName: 'สมชาย' }, model: 'DEEPAL S07', colors: ['ขาว', 'เทา'] }, 'เอ')
    expect(m).toContain('สวัสดีครับคุณสมชาย')
    expect(m).toContain('DEEPAL S07')
    expect(m).toContain('มีสีขาว / เทา')
    expect(m).toContain('— เอ')
  })
})

import { colorMatch } from './stockLeads.js'
describe('v1.0.2094 colorMatch + color-first arrivals', () => {
  it('matches loosely', () => {
    expect(colorMatch('ขาวมุก', 'ขาว')).toBe(true)
    expect(colorMatch('Pearl White', 'สีขาว')).toBe(true)
    expect(colorMatch('Graphite Grey', 'เทา')).toBe(true)
    expect(colorMatch('ดำ', 'ขาว')).toBe(false)
    expect(colorMatch('', 'ขาว')).toBe(false)
  })
  it('rows put color hits first + message mentions wanted color', () => {
    const today = '2026-12-12'
    const v = [{ model: 'S07', color: 'Pearl White', status: 'available', arrivedAt: '2026-12-11' }]
    const cs = [{ id: 'a', stage: 'pp', interestedModel: 'S07', temperature: 'hot', firstName: 'ก' }, { id: 'b', stage: 'pp', interestedModel: 'S07', temperature: 'cold', interestedColor: 'ขาว', firstName: 'ข' }]
    const rows = newArrivalLeadRows(v, cs, today)
    expect(rows[0].c.id).toBe('b')
    expect(rows[0].colorHit).toBe('Pearl White')
    expect(newArrivalMessage(rows[0])).toContain('ที่คุณอยากได้')
    expect(newArrivalLeadLine(v, cs.map(c => ({ ...c, assignedTo: 'บี' })), 'บี', today)).toContain('ข🎨')
  })
})

import { leadModelSpec, leadModelAnswer } from './opsQuestions.js'
describe('v1.0.2095 leads by wanted color', () => {
  const cs = [
    { id: 1, stage: 'pp', interestedModel: 'S07', interestedColor: 'ขาว', firstName: 'วิภา', temperature: 'hot' },
    { id: 2, stage: 'pp', interestedModel: 'L07', interestedColor: 'ขาวมุก', firstName: 'มานี' },
    { id: 3, stage: 'pp', interestedModel: 'S07', interestedColor: 'ดำ', firstName: 'ชูใจ' },
  ]
  it('spec', () => {
    expect(leadModelSpec('ใครอยากได้สีขาว')).toEqual({ kind: 'leadmodel', model: '', color: 'ขาว' })
    expect(leadModelSpec('ใครสนใจ S07 สีขาว')).toEqual({ kind: 'leadmodel', model: 'S07', color: 'ขาว' })
  })
  it('answer', () => {
    expect(leadModelAnswer(cs, { color: 'ขาว' }).n).toBe(2)
    expect(leadModelAnswer(cs, { model: 'S07', color: 'ขาว' }).n).toBe(1)
    expect(leadModelAnswer(cs, { color: 'แดง' }).text).toContain('ยังไม่มีลูกค้า')
  })
})

import { quoteRecordFromLine } from './quoteLineCmd.js'
describe('v1.0.2096 quote color from customer', () => {
  it('uses interestedColor', () => {
    const r = quoteRecordFromLine({ customer: { id: 'C1', firstName: 'วิภา', interestedColor: 'สีขาว' }, name: 'วิภา', v: { brand: 'DEEPAL', model: 'S07', price: 1000000 }, rate: 3, today: '2026-12-12', validUntil: '2027-01-11' })
    expect(r.color).toBe('ขาว')
  })
})
