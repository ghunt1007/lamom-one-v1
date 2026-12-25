import { describe, it, expect } from 'vitest'
import { parseOpsSpec } from './opsQuestions.js'
import { isTodayQuestion } from './todayBrief.js'
import { isQuoteViewsQuestion } from './quoteShare.js'
import { demoFleetAnswer, isDemoFleetAsk } from './stockCountAsk.js'

describe('v1.0.3117', () => {
  it('งานที่ฉันต้องทำวันนี้ = งานวันนี้', () => {
    expect(isTodayQuestion('งานที่ฉันต้องทำวันนี้')).toBe(true)
    expect(isTodayQuestion('งานที่ต้องทำมีอะไรบ้าง')).toBe(true)
  })
  it('ส่งข้อความมายังไม่ตอบ = แชตค้างตอบ', () => {
    expect(parseOpsSpec('ลูกค้าคนไหนส่งข้อความมายังไม่ตอบ')).toEqual({ kind: 'line' })
  })
  it('เปิดลิงก์ใบเสนอวันนี้ / เปิดแล้วยังไม่ตอบ', () => {
    expect(isQuoteViewsQuestion('ลูกค้าคนไหนเปิดลิงก์ใบเสนอราคาวันนี้')).toBe(true)
    expect(isQuoteViewsQuestion('ใบเสนอราคาที่ลูกค้าเปิดดูแล้วแต่ยังไม่ตอบ')).toBe(true)
  })
  it('รถทดลองขับ: ว่าง/ใครใช้/กี่กิโล', () => {
    for (const q of ['รถทดลองขับคันไหนว่าง', 'ใครยืมรถทดลองขับอยู่', 'รถทดลองขับวิ่งไปกี่กิโล']) expect(parseOpsSpec(q)).toEqual({ kind: 'demofleet' })
    expect(isDemoFleetAsk('นัดทดลองขับวันนี้')).toBe(false)
    const r = demoFleetAnswer([{ model: 'S07', plate: 'ทด-1', status: 'available', soc: 90, mileage: 1200, insuranceExp: '2027-01-10' }, { model: 'L07', status: 'in_use', note: 'ลูกค้า: มาลี · เซลส์: วิภา' }], { today: '2026-12-25' })
    expect(r.text).toContain('ว่าง 1 · ออกอยู่ 1')
    expect(r.text).toContain('แบต 90% · 1,200 กม.')
    expect(r.text).toContain('ลูกค้า: มาลี')
    expect(r.text).toContain('⚠️ ประกัน S07 (ทด-1) หมด 10/01/2570')
  })
})
