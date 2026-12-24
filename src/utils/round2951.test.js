import { describe, it, expect } from 'vitest'
import { parseAheadSpec, spanRange, aheadStats, aheadBriefText } from './aheadBrief.js'
import { docAskSpec, finDocsWhoAnswer } from './docAsk.js'
import { parseLineCommand, buildWeekText } from '../../workers/daily-report.js'

const T = '2026-12-24'
describe('v1.0.2951 นัดตามวันที่ + ใครขาดเอกสารไหน', () => {
  it('อ่านวันที่/ช่วง', () => {
    const R = (q, t = T) => { const s = parseAheadSpec(q); return s?.mode === 'span' ? [spanRange(s, t).from, spanRange(s, t).to] : null }
    expect(R('นัด 31/12')).toEqual(['2026-12-31', '2026-12-31'])
    expect(R('วันที่ 5/1 มีนัดไหม')).toEqual(['2027-01-05', '2027-01-05'])
    expect(R('นัดวันที่ 3')).toEqual(['2027-01-03', '2027-01-03'])
    expect(R('นัดเดือนหน้า')).toEqual(['2027-01-01', '2027-01-31'])
    expect(R('วันหยุดปีใหม่มีนัดใครไหม')).toEqual(['2026-12-30', '2027-01-03'])
    expect(R('นัดช่วงปีใหม่', '2027-01-02')).toEqual(['2026-12-30', '2027-01-03'])
    for (const q of ['นัดวิภา 31/12', 'นัด 0820000001 พรุ่งนี้', 'นัด 31', 'นัด 40/12', 'นัดสัปดาห์หน้า']) expect(R(q), q).toBeNull()
    expect(parseLineCommand('นัดวิภา 31/12')?.type).not.toBe('week')
  })
  it('คำตอบ LINE และ LAMI', () => {
    const fu = { id: 'f', customerId: 'c', customerName: 'มานะ', salesperson: 'บี', status: 'pending', dueDate: '2026-12-31' }
    const spec = parseAheadSpec('นัด 31/12')
    const line = buildWeekText({ followups: [fu], testDrives: [], appointments: [], bookings: [] }, 'บี', T, 'span', spec)
    expect(line).toMatch(/^📅 ตารางนัด 31\/12\/\d{4} ของคุณ/); expect(line).toContain('มานะ')
    const lami = aheadBriefText(aheadStats({ customers: [{ id: 'c', firstName: 'มานะ' }], followups: [fu], today: T, mode: 'span', spec }))
    expect(lami).toMatch(/นัดวันที่ 31\/12/); expect(lami).toContain('มานะ')
  })
  it('ใครขาดเอกสารไหน', () => {
    expect(docAskSpec('ลูกค้าที่ขาดทะเบียนบ้าน')).toEqual({ kind: 'findocswho', doc: 'ทะเบียนบ้าน' })
    expect(docAskSpec('ใครขาดเอกสารบ้าง')).toEqual({ kind: 'findocswho' })
    const a = { custName: 'มานะ', status: 'draft', documents: [], occupation: 'พนักงานบริษัทเอกชน' }
    expect(finDocsWhoAnswer([a], { doc: 'สลิปเงินเดือน' }).text).toMatch(/ยังขาดสลิปเงินเดือน 1 ราย[\s\S]*มานะ/)
    expect(finDocsWhoAnswer([], { doc: 'บัตรประชาชน' }).n).toBe(0)
  })
})
