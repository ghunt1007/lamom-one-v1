// (v1.0.3129) กรองใบเสนอราคา: รุ่น / เงินสด / ส่วนลดเกิน / รถเทิร์น / ดาวน์เฉลี่ย / ใครออกเยอะสุด
import { describe, it, expect } from 'vitest'
import { parseQuoteSpec, quoteStats, quoteBriefText } from './quoteQuestions.js'

const quotes = [
  { status: 'sent', customerName: 'ก', model: 'S07', vehicleLabel: 'DEEPAL S07', payType: 'cash', basePrice: 1299000, finalPrice: 1249000, createdDate: '2026-12-03', salesperson: 'วิภา' },
  { status: 'accepted', customerName: 'ข', model: 'L07', vehicleLabel: 'DEEPAL L07', basePrice: 1199000, discount: 20000, finalPrice: 1179000, downPayment: 300000, tradeIn: 250000, createdDate: '2026-11-20' },
  { status: 'draft', customerName: 'ค', model: 'S07', vehicleLabel: 'DEEPAL S07', basePrice: 1299000, finalPrice: 1299000, downPayment: 200000, createdDate: '2026-12-10' },
]
const ask = q => quoteBriefText(quoteStats({ quotes, today: '2026-12-25' }), parseQuoteSpec(q))

describe('v1.0.3129', () => {
  it('parses filters but leaves commands alone', () => {
    expect(parseQuoteSpec('ใบเสนอรุ่น S07 เดือนนี้')).toEqual({ focus: 'filter', model: 'S07', month: true })
    expect(parseQuoteSpec('ใครออกใบเสนอเยอะสุด')).toMatchObject({ focus: 'outcome', bySeller: true })
    expect(parseQuoteSpec('ทำใบเสนอ S07 ให้มาลี')).toBeNull()
    expect(parseQuoteSpec('ใบเสนอที่ยังไม่ได้ส่ง')).toEqual({ focus: 'unsent' })
  })
  it('answers from the quotes', () => {
    expect(ask('ใบเสนอรุ่น S07 เดือนนี้')).toContain('2 ใบ')
    expect(ask('ใบเสนอเงินสดกี่ใบ')).toContain('เงินสด: 1 ใบ')
    expect(ask('ใบเสนอราคาที่ให้ส่วนลดเกิน 30000')).toContain('ก · DEEPAL S07')
    expect(ask('ใบเสนอราคาที่ให้ส่วนลดเกิน 30000')).not.toContain('ข ·')
    expect(ask('ใบเสนอที่มีรถเทิร์น')).toContain('เทิร์น 250,000')
    expect(ask('ดาวน์เฉลี่ยในใบเสนอ')).toContain('250,000 บาท (จาก 2 ใบที่ผ่อน)')
  })
})
