import { describe, it, expect } from 'vitest'
import { parseOpsSpec, noteSearchTerm } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
import { isGenericPayAsk, payOverview } from './payQuestions.js'
import { parseBookingListSpec } from './bookingQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'
describe('v1.0.3218', () => {
  it('ต่อรองราคา = ค้นโน้ตหลายคำ', () => {
    expect(parseOpsSpec(normalizeQuery('ลูกค้าต่อรองราคา'))).toEqual({ kind: 'notesearch', term: 'ต่อรอง|ต่อราคา|ขอลด|ส่วนลด|แพง' })
    expect(noteSearchTerm('ใครขอส่วนลดเยอะสุด')).toBe('')
    expect(noteSearchTerm('ขอส่วนลดให้มาลี')).toBe('')
  })
  it('ค่างวดไม่บอกรุ่น', () => {
    expect(isGenericPayAsk('ค่างวดเท่าไหร่')).toBe(true); expect(isGenericPayAsk('ผ่อนเดือนละเท่าไหร่')).toBe(true); expect(isGenericPayAsk('ค่างวด S07')).toBe(false)
    expect(parseLineCommand('ค่างวดเท่าไหร่')).toMatchObject({ type: 'pay', all: true })
    const t = payOverview([{ brand: 'GAC AION', model: 'AION V', price: 800000 }, { brand: 'DEEPAL', model: 'S07', price: 1000000 }, { brand: 'DEEPAL', model: 'S07', price: 1100000 }, { brand: 'BYD', model: 'Dolphin', price: 500000 }], s => s, { brands: ['deepal', 'aion'] })
    expect(t).toContain('• AION V ฿800,000'); expect(t).toContain('• DEEPAL S07 ฿1,000,000'); expect(t).not.toContain('Dolphin'); expect(t).not.toContain('1,100,000')
  })
})
describe('v1.0.3218 booking', () => {
  it('ยังไม่ยื่นไฟแนนซ์ ไม่มีคำถาม', () => {
    expect(parseBookingListSpec('ลูกค้าจองแล้วยังไม่ได้ยื่นไฟแนนซ์')).toMatchObject({ noSubmit: true })
    expect(parseBookingListSpec('ยังไม่ส่งเคสไฟแนนซ์')).toMatchObject({ noSubmit: true })
  })
})
