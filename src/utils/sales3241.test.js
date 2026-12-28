import { describe, it, expect } from 'vitest'
import { hotListAnswer } from './opsQuestions.js'
import { salesPhraseRewrite, salesAlias } from './salesPhrase.js'
import { howtoAsk, howtoText } from './saleHowto.js'

describe('v1.0.3241 phrasing', () => {
  it('warm/cold lists', () => {
    const cs = [{ firstName: 'มาลี', temperature: 'warm', stage: 'lead', createdAt: '2026-12-20' }, { firstName: 'สมพร', temperature: 'hot', stage: 'lead' }]
    const w = hotListAnswer(cs, { today: '2026-12-28', temp: 'warm' })
    expect(w.n).toBe(1); expect(w.text).toContain('🌤 ลูกค้า WARM'); expect(w.text).toContain('มาลี')
    expect(hotListAnswer(cs, { today: '2026-12-28' }).text).toContain('สมพร')
    expect(hotListAnswer(cs, { today: '2026-12-28', temp: 'cold' }).n).toBe(0)
  })
  it('rewrites', () => {
    expect(salesPhraseRewrite('ฉันลาเหลือกี่วัน')).toBe('วันลาเหลือกี่วัน')
    expect(salesPhraseRewrite('ลาป่วยเหลือกี่วัน')).toBe('วันลาเหลือกี่วัน')
    expect(salesPhraseRewrite('รายชื่อลูกค้าของฉัน')).toBe('ลูกค้าของฉัน')
    expect(salesPhraseRewrite('ต้องเตรียมเงินเท่าไหร่วันรับรถ')).toBe('ค่าใช้จ่ายวันออกรถ')
    expect(salesAlias('เอกสารจองรถ')).toBe('จองรถใช้เอกสารอะไรบ้าง')
  })
  it('password how-to', () => {
    for (const q of ['ลืมรหัสผ่าน', 'เข้าแอปไม่ได้', 'รีเซ็ตรหัสผ่าน']) expect(howtoAsk(q), q).toBe('pwreset')
    expect(howtoAsk('รหัสผ่านไวไฟร้าน')).not.toBe('pwreset')
    expect(howtoText('pwreset')).toContain('ลืมรหัสผ่าน')
  })
})

describe('v1.0.3242 sales record phrasing', () => {
  it('rewrites', () => {
    expect(salesPhraseRewrite('โทรมาลีแล้ว ยังไม่ตัดสินใจ')).toBe('โทรแล้ว มาลี ยังไม่ตัดสินใจ')
    expect(salesPhraseRewrite('มาลีมาทดลองขับแล้ว ชอบมาก')).toBe('มาลีทดลองขับแล้ว ชอบมาก')
    expect(salesPhraseRewrite('มาลีโอเคแล้ว นัดเซ็นสัญญาศุกร์นี้')).toBe('นัดมาลี เซ็นสัญญาศุกร์นี้')
    expect(String(salesPhraseRewrite('โทรลูกค้าแล้ว 5 คน'))).not.toMatch(/^โทรแล้ว ลูกค้า/)
  })
})

describe('v1.0.3243 owner summary aliases', () => {
  it('aliases', () => {
    expect(salesAlias('สรุปสัปดาห์นี้')).toBe('สรุปยอดสัปดาห์นี้')
    expect(salesAlias('รายงานประจำวัน')).toBe('สรุปวันนี้')
    expect(salesAlias('เทียบปีที่แล้ว')).toBe('ยอดปีนี้เทียบปีที่แล้ว')
    expect(salesAlias('ลูกค้ายกเลิกเดือนนี้')).toBe('ใครถอนจองเดือนนี้')
    expect(salesAlias('ค่าคอมทีมรวม')).toBe('ค่าคอมรวมทั้งทีม')
    expect(salesAlias('เงินเดือนทีมเดือนนี้')).toBe('เงินเดือนรวมเดือนนี้')
  })
})
