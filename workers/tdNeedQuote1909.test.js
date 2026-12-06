import { describe, it, expect } from 'vitest'
import { buildMorningSections, focusLines } from './daily-report.js'
import { tdNeedQuote } from '../src/utils/quoteQuestions.js'
const today = '2026-12-06'
const base = { bookings: [], customers: [], followups: [], quotes: [] }
const tds = [
  { id: 't1', customerName: 'วิภา ทดสอบ', model: 'S07', date: '2026-12-05', status: 'done', result: 'interested', staff: 'สมชาย', phone: '081-111-1111' },
  { id: 't2', customerName: 'มานี', model: 'S05', date: '2026-12-03', status: 'done', result: 'maybe', staff: 'สมชาย' },
  { id: 't3', customerName: 'ปิติ', model: 'L07', date: '2026-12-04', status: 'done', result: 'notinterested', staff: 'สมชาย' },
  { id: 't4', customerName: 'ชูใจ', model: 'S07', date: '2026-11-10', status: 'done', result: 'interested', staff: 'สมชาย' },
  { id: 't5', customerName: 'จองแล้ว', customerId: 'cb', model: 'S07', date: '2026-12-04', status: 'done', result: 'interested', staff: 'สมชาย' },
]
describe('tdNeedQuote (v1.0.1909)', () => {
  it('interested/maybe in 10 days with no quote', () => {
    const r = tdNeedQuote(tds, [{ customerName: 'มานี ใจดี', createdDate: '2026-12-04', status: 'sent' }], today, { customers: [{ id: 'cb', stage: 'booking' }] })
    expect(r.map(x => x.name)).toEqual(['วิภา ทดสอบ'])
    expect(r[0]).toMatchObject({ ago: 1, result: 'interested', staff: 'สมชาย' })
  })
  it('quote matched by phone counts', () => {
    expect(tdNeedQuote(tds.slice(0, 1), [{ customerName: 'อื่น', phone: '0811111111', createdDate: '2026-12-05' }], today)).toEqual([])
  })
  it('shows in the seller 09:00 message + focus', () => {
    const [sec] = buildMorningSections({ ...base, testDrives: tds.slice(0, 1) }, { today })
    expect(sec.text).toContain('🧾 ทดลองขับแล้วสนใจ ยังไม่ได้ออกใบเสนอราคา: 1 ราย · พิมพ์: ออกใบเสนอ <ชื่อ> <รุ่น>')
    expect(sec.text).toContain('วิภา ทดสอบ (S07) · ขับเมื่อ เมื่อวาน · สนใจมาก')
    expect(sec.focus.join('\n')).toContain('ออกใบเสนอราคาให้ วิภา ทดสอบ (S07)')
  })
})
