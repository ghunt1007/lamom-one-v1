import { describe, it, expect } from 'vitest'
import { dealRisks, dealRiskAnswer } from './dealRisk.js'
import { parseOpsSpec, sboardAnswer } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
import { isMonthQuestion, monthStats } from './monthBrief.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const today = '2026-12-28'
const bookings = [
  { id: 'b1', custName: 'เอ', status: 'รอผลไฟแนนซ์', finStatus: 'ไม่ผ่าน', bookingDate: '2026-12-20', salesName: 'กมล' },
  { id: 'b2', custName: 'บี', status: 'รอรถ', deliveryDate: '2026-12-18', bookingDate: '2026-12-01', salesName: 'วิภา' },
  { id: 'b3', custName: 'ซี', status: 'รอรถ', deliveryDate: '2026-12-30', bookingDate: '2026-12-20', salesName: 'วิภา' },
  { id: 'b4', custName: 'ดี', status: 'ส่งมอบแล้ว', finStatus: 'ไม่ผ่าน', cutDate: '2026-12-10' },
  { id: 'b5', custName: 'อี', status: 'ถอนจอง', deliveryDate: '2026-12-01' },
]
const customers = [
  { id: 'c1', firstName: 'ฮอต', stage: 'pp', temperature: 'hot', lastContactAt: '2026-12-15', assignedTo: 'กมล' },
  { id: 'c2', firstName: 'เพิ่งคุย', stage: 'pp', temperature: 'hot', lastContactAt: '2026-12-27' },
  { id: 'c3', firstName: 'เย็น', stage: 'pp', temperature: 'cold', lastContactAt: '2026-10-01' },
  { id: 'c4', firstName: 'จองแล้ว', stage: 'pp', temperature: 'hot', bookingId: 'b1', lastContactAt: '2026-10-01' },
]
describe('ดีลเสี่ยงหลุด', () => {
  it('เรียงตามความหนัก และไม่นับใบที่จบแล้ว/ลูกค้าที่เพิ่งคุย', () => {
    expect(dealRisks({ bookings, customers, today }).map(x => x.name)).toEqual(['เอ', 'ฮอต', 'บี'])
  })
  it('เห็นเฉพาะรายชื่อที่มีสิทธิ์', () => {
    const r = dealRiskAnswer({ bookings, customers, today, mineB: b => b.salesName === 'วิภา', mineC: () => false })
    expect(r.n).toBe(1); expect(r.text).toContain('บี'); expect(r.text).not.toContain('เอ ·'); expect(r.text).toContain('เลยวันนัดส่งมอบ 10 วัน')
  })
  it('ไม่มีสัญญาณ = บอกตรงๆ', () => expect(dealRiskAnswer({ today }).n).toBe(0))
})
describe('คำถามภาพรวมไปถูกคำตอบ', () => {
  const kind = q => parseOpsSpec(normalizeQuery(q))?.kind
  it.each([['รถค้างส่งมอบกี่คัน', 'sboard'], ['มูลค่ารถที่ค้างส่งเท่าไหร่', 'sboard'], ['สถานะใบจองทั้งหมด', 'sboard'], ['สิ้นเดือนนี้จะได้กี่คัน', 'dlvfc'],
    ['ดีลไหนเสี่ยงหลุดที่สุด', 'dealrisk'], ['ใบจองเสี่ยงหลุดเดือนนี้', 'dealrisk'], ['ใบจองไหนเสี่ยงถอน', 'cancelrisk'], ['วันนี้ส่งมอบใครบ้าง', 'delivery']])('%s → %s', (q, k) => expect(kind(q)).toBe(k))
  it('LINE เข้าใจเหมือนกัน', () => {
    expect(isMonthQuestion('ใบจองเสี่ยงหลุดเดือนนี้')).toBe(false)
    expect(parseLineCommand('ใบจองเสี่ยงหลุดเดือนนี้').kind).toBe('dealrisk')
    expect(parseLineCommand('รถค้างส่งมอบกี่คัน').type).toBe('sboard')
  })
  it('ใบที่ไม่มีราคาไม่ทำให้พัง และบอกว่าไม่รวม · สรุปเดือนนับค้างเท่ากัน', () => {
    const bs = [{ status: 'รอรถ', price: 1000000 }, { status: 'รอรถ' }, { status: 'ตัดตัวเลขรอส่งมอบ', price: 500000, cutDate: '2026-12-20' }]
    const r = sboardAnswer(bs, { today })
    expect(r.n).toBe(3); expect(r.text).toContain('฿1,500,000 (ไม่รวมใบที่ยังไม่กรอกราคา)')
    expect(monthStats({ bookings: bs, today }).open).toBe(3)
  })
})
