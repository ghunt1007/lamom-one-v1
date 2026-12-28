import { describe, it, expect } from 'vitest'
import { voiceRows, awaitingVoice, voiceStats, needsReply } from './voiceRows.js'
const src = {
  csat: [{ id: 'a', customer: 'วิภา', phone: '081-111-1111', csat: 5, nps: 10, date: '2026-12-20' }, { id: 'n', customer: 'นที', csat: 0, nps: 3, date: '2026-12-19' }, { id: 'x', csat: 1, deleted: true }],
  reviews: [{ id: 'r', customer: 'ก้อง', score: 3, channel: 'Google Review', date: '2026-12-21T03:00:00Z', replied: false }],
  feedback: [{ id: 'f', type: 'complaint', customerName: 'ดาว', score: null, maxScore: 5, date: '2026-12-22' }, { id: 'g', type: 'nps', customerName: 'เก่า', score: 4, maxScore: 5, date: '2026-01-01' }],
  responses: [{ feedbackId: 'f', response: 'ขออภัยค่ะ' }],
}
describe('เสียงลูกค้าชุดเดียว (v1.0.3265)', () => {
  const rows = voiceRows(src), st = voiceStats(rows)
  it('รวมทุกช่องทาง ใหม่สุดก่อน และค่าเฉลี่ยนับเฉพาะที่มีคะแนน', () => {
    expect(rows.map(r => r.id)).toEqual(['f', 'r', 'a', 'n', 'g'])
    expect(st.scored).toBe(3)
    expect(st.avg).toBe(4)
  })
  it('NPS ใช้เฉพาะสเกล 0–10 (ของเก่าที่กรอกเป็นดาวไม่นับเป็นคนไม่แนะนำ)', () => {
    expect(st.npsN).toBe(2)
    expect(st.nps).toBe(0)
  })
  it('ร้องเรียนที่ตอบแล้วไม่ค้าง รีวิวที่ยังไม่ตอบต้องตอบ', () => {
    expect(st.complaints).toBe(0)
    expect(rows.filter(needsReply).map(r => r.id)).toEqual(['r'])
  })
  it('รับรถแล้วไม่มีคะแนน = รอขอ ไม่ใช่ 0 ดาว', () => {
    const b = (id, custName, x = {}) => ({ id, custName, status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-15', ...x })
    const w = awaitingVoice([b('1', 'ใหม่'), b('2', 'คุณวิภา'), b('3', 'โทรตรง', { phone: '0811111111' }), b('4', 'ให้แล้ว', { rated: { score: 5 } }), b('5', 'นานแล้ว', { actualDeliveryDate: '2026-01-01' }), b('6', 'ตัดเลข', { status: 'ตัดตัวเลขรอส่งมอบ' })], rows, { today: '2026-12-28' })
    expect(w.map(x => x.id)).toEqual(['1'])
  })
  it('ไม่มีข้อมูล = ไม่มีค่าเฉลี่ย ไม่ใช่ 0', () => expect(voiceStats([])).toMatchObject({ avg: null, nps: null, split: '' }))
})
