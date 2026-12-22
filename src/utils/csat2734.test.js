import { describe, it, expect } from 'vitest'
import { parseDocReply, surveyLine, csatRecord, customerNoteText, resultFromHistory, docPending, PERSON_CATEGORIES, NO_KB_CATEGORIES } from './docReader.js'

const c = { id: 'c1', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0811111111', interestedModel: 'S07' }
describe('v1.0.2734 csat_form', () => {
  it('parses survey, clamps values', () => {
    const r = parseDocReply(JSON.stringify({ category: 'csat_form', title: 'แบบประเมิน', summary: 's', customer: { name: 'วิภา ทดสอบ' }, survey: { csat: 4.4, nps: 12, comment: 'บริการดีมาก', kind: 'service', staff: 'เอ' } }))
    expect(r.survey).toMatchObject({ csat: 4, nps: null, comment: 'บริการดีมาก', kind: 'service', staff: 'เอ' })
    expect(PERSON_CATEGORIES).toContain('csat_form')
    expect(NO_KB_CATEGORIES).toContain('csat_form')
  })
  it('record + dup + low flag', () => {
    const rec = csatRecord({ csat: 2, nps: 3, comment: 'รอนาน', date: '2026-12-21', kind: 'delivery' }, c, { today: '2026-12-22', rows: [] })
    expect(rec).toMatchObject({ customerId: 'c1', customer: 'วิภา ทดสอบ', csat: 2, nps: 3, date: '2026-12-21T12:00:00.000Z', surveyed: true, low: true, model: 'S07' })
    expect(csatRecord({ csat: 5 }, c, { today: '2026-12-22', rows: [{ customerId: 'c1', date: '2026-12-22T03:00:00Z' }] })).toEqual({ dup: true })
    expect(csatRecord({ csat: 0 }, c, { today: '2026-12-22' })).toBeNull()
    expect('nps' in csatRecord({ csat: 5, nps: null }, c, { today: '2026-12-22' })).toBe(false)
  })
  it('line + note + pending roundtrip', () => {
    expect(surveyLine({ csat: 4, nps: 9, comment: 'ดี', kind: 'delivery' })).toBe('⭐ ความพึงพอใจหลังรับรถ ★★★★☆ (4/5) · แนะนำเพื่อน 9/10 · "ดี"')
    const r = { category: 'csat_form', title: 't', summary: 's', customer: { name: 'วิภา', docTypes: ['แบบประเมินความพึงพอใจ'] }, survey: { csat: 5, nps: null, comment: '', kind: 'delivery' } }
    expect(customerNoteText(r)).toContain('★★★★★')
    const p = docPending(r)
    expect(p.survey.csat).toBe(5)
    expect(resultFromHistory({ category: 'csat_form', title: 't', pending: p }).survey.csat).toBe(5)
  })
})

describe('v1.0.2735 low score follow-up', async () => {
  const { csatFollowup } = await import('./docReader.js')
  it('only for low scores, once', () => {
    const fu = csatFollowup({ csat: 2, comment: 'รอนาน' }, { ...c, assignedTo: 'เอ' }, { today: '2026-12-22' })
    expect(fu).toMatchObject({ purpose: 'ลูกค้าให้คะแนนต่ำ', dueDate: '2026-12-22', salesperson: 'เอ', type: 'call' })
    expect(fu.note).toContain('"รอนาน"')
    expect(csatFollowup({ csat: 4 }, c, { today: '2026-12-22' })).toBeNull()
    expect(csatFollowup({ csat: 1 }, c, { today: '2026-12-22', followups: [{ customerId: 'c1', purpose: 'ลูกค้าให้คะแนนต่ำ', status: 'pending' }] })).toBeNull()
  })
})

describe('v1.0.2736 LINE read reply shows survey', async () => {
  const { docReadReply } = await import('../../workers/lineDoc.js')
  it('has star line', () => {
    const res = parseDocReply(JSON.stringify({ category: 'csat_form', title: 't', summary: 's', customer: { name: 'วิภา' }, survey: { csat: 3, comment: 'โอเค' } }))
    const out = docReadReply(res, { code: 'AB12' })
    expect(JSON.stringify(out)).toContain('★★★☆☆ (3/5)')
  })
})
