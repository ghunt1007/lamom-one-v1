import { describe, it, expect } from 'vitest'
import { spokenAnswer } from './spokenAnswer.js'
describe('v1.0.3324 อ่านคำตอบออกเสียง', () => {
  it('อ่านเงินเป็นบาท ตัดหมายเหตุ และบอกว่ายังมีต่อบนจอ', () => {
    const t = spokenAnswer('🧮 S07 · ราคา ฿1,099,000\n• 48 งวด → ฿21,633/เดือน\nℹ️ ประมาณการ\nก\nข\nค')
    expect(t).toContain('1,099,000 บาท'); expect(t).toContain('48 งวด 21,633 บาท ต่อเดือน')
    expect(t).not.toContain('ประมาณการ'); expect(t).toContain('ที่เหลือดูบนจอ')
  })
  it('สั้นก็อ่านครบ', () => expect(spokenAnswer('วันนี้ไม่มีนัด')).toBe('วันนี้ไม่มีนัด'))
})
