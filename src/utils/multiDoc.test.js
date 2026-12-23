import { describe, it, expect } from 'vitest'
import { DOC_CATEGORIES, parseDocReply, docReaderPrompt } from './docReader.js'
import { cleanOthers, partHint, partLabel, othersLine } from './multiDoc.js'
import { parseDocCmd, joinParts } from '../../workers/lineDoc.js'

const C = DOC_CATEGORIES
describe('v1.0.2863 ไฟล์เดียวหลายเอกสาร', () => {
  it('ใบจอง + สลิป + บัตร → เหลือ 2 ฉบับให้อ่านต่อ', () => {
    const r = parseDocReply(JSON.stringify({ category: 'booking_form', title: 'ใบจอง', summary: 'x', booking: { model: 'S07' }, customer: { name: 'นายสมชาย ใจดี' },
      others: [{ category: 'payment_slip', title: 'สลิป 5,000', who: 'สมชาย ใจดี', pages: 'หน้า 2' }, { category: 'customer_doc', title: 'บัตรประชาชน', who: 'นายสมชาย ใจดี', pages: '3-4' }] }))
    expect(r.others.map(o => [o.category, o.who, o.pages])).toEqual([['payment_slip', 'สมชาย ใจดี', '2'], ['customer_doc', 'สมชาย ใจดี', '3-4']])
  })
  it('เอกสารไฟแนนซ์ของคนเดียวกัน = ฉบับเดียว · ของคนละคน = แยก', () => {
    const o = [{ category: 'customer_doc', title: 'สลิปเงินเดือน', who: 'สมชาย ใจดี' }, { category: 'customer_doc', title: 'บัตร', who: 'วิภา ใจดี' }, { category: 'customer_doc', title: 'ทะเบียนบ้าน', who: 'วิภา ใจดี' }]
    expect(cleanOthers(o, 'customer_doc', C, { who: 'นายสมชาย ใจดี' }).map(x => x.who)).toEqual(['วิภา ใจดี'])
  })
  it('ตารางหลายแถว/ของแปลก ไม่แยก', () => {
    expect(cleanOthers([{ category: 'booking_list', title: 'แถว 2' }], 'booking_list', C)).toEqual([])
    expect(cleanOthers([null, 'x', { category: 'other' }, { category: 'ไม่มีจริง' }, {}], 'receipt', C)).toEqual([])
    expect(cleanOthers('สลิป', 'receipt', C)).toEqual([])
    expect(parseDocReply('{"category":"receipt","title":"a","summary":"b","others":[]}').others).toBeUndefined()
  })
  it('สลิป 2 ใบในรูปเดียว แยกได้ ไม่ซ้ำ ไม่เกิน 6', () => {
    const s = i => ({ category: 'payment_slip', title: `สลิป ${i}`, who: '' })
    expect(cleanOthers([s(1), s(1), s(2), s(3), s(4), s(5), s(6), s(7)], 'payment_slip', C)).toHaveLength(6)
  })
  it('คำสั่งอ่านเฉพาะฉบับ + ป้าย', () => {
    const o = { category: 'payment_slip', title: 'สลิป 5,000', who: 'สมชาย', pages: '2' }
    expect(partHint(o, C)).toContain('เฉพาะฉบับนี้'); expect(partHint(o, C)).toContain('payment_slip')
    expect(partLabel(o, C)).toBe('💸 สลิป 5,000 · สมชาย (หน้า 2)')
    expect(othersLine([o], C)).toContain('มี 2 เอกสาร'); expect(othersLine([], C)).toBe('')
    expect(docReaderPrompt({})).toContain('"others"')
  })
  it('LINE: ปุ่มบันทึกทั้งหมด + คำสั่งหลายรหัส', () => {
    const q = c => [{ label: '✅ บันทึก', text: `บันทึกเอกสาร ${c}` }, { label: 'x', text: 'ถามเอกสาร abcde y' }]
    const j = joinParts({ text: 'A', quick: q('ab2cd') }, [{ text: 'B', quick: q('ef3gh') }], [{ category: 'payment_slip', title: 'สลิป' }])
    expect(j.quick[0]).toEqual({ label: '✅ บันทึกทั้งหมด', text: 'บันทึกเอกสาร ab2cd ef3gh' })
    expect(j.quick.map(x => x.label)).toEqual(['✅ บันทึกทั้งหมด', '1) ✅ บันทึก', 'x', '2) ✅ บันทึก'])
    expect(parseDocCmd(j.quick[0].text)).toEqual({ act: 'save', codes: ['ab2cd', 'ef3gh'] })
    expect(parseDocCmd('บันทึกเอกสาร ab2cd 2')).toEqual({ act: 'save', code: 'ab2cd', pick: 2 })
    expect(parseDocCmd('บันทึกเอกสาร ab2cd')).toEqual({ act: 'save', code: 'ab2cd', pick: 0 })
  })
})
