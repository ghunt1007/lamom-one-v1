import { reuseQuote } from './quoteCopy.js'
import { normalizeQuery } from './queryNormalize.js'
import { parseNameHandoff } from '../../workers/handoffAck.js'
import { describe, it, expect } from 'vitest'
import { parseLineCommand } from '../../workers/daily-report.js'
import { finResultFromText } from './finDocList.js'
import { parseLineLead, parseLeadText } from './leadText.js'
import { detectLeadIntent } from './searchIntent.js'
import { briefTarget } from './customerBrief.js'
import { custAsk, custAskLine } from './custAsk.js'
import { storyTip } from './storyTips.js'

const T = q => parseLineCommand(q)
describe('v1.0.2944 ประโยคเซลส์', () => {
  it('จองคิวทดลองขับ = ลงนัด ไม่ใช่ดูรายการ', () => {
    expect(T('จองคิวทดลองขับให้วิภาพรุ่งนี้บ่าย 2')).toMatchObject({ type: 'tdbook', q: 'วิภา', when: 'พรุ่งนี้', time: '14:00' })
    expect(T('จองลองขับให้วิภาเสาร์นี้ 10 โมง')).toMatchObject({ type: 'tdbook', q: 'วิภา', time: '10:00' })
    expect(T('จองลองขับพรุ่งนี้มีใครบ้าง').type).toBe('testdrive')
  })
  it('ไม่มาแล้ว ≠ มาแล้ว', () => {
    expect(T('พรุ่งนี้วิภาไม่มาแล้ว')).toMatchObject({ type: 'note' })
    expect(T('วันนี้วิภาไม่ว่าง').type).toBe('note')
    expect(T('วิภาขอยกเลิกนัดพรุ่งนี้')).toMatchObject({ type: 'apptchange', act: 'cancel', q: 'วิภา' })
    expect(storyTip('มาไม่ได้แล้ว พรุ่งนี้', { first: 'วิภา' })).toContain('เลื่อนนัด วิภา')
  })
  it('ติดบูโรเฉยๆ ไม่ปิดใบยื่นไฟแนนซ์', () => {
    for (const q of ['วิภาติดบูโร', 'วิภาเคยติดบูโร', 'วิภาติดเครดิตบูโรอยู่']) expect(finResultFromText(q), q).toBe('')
    for (const q of ['วิภาไฟแนนซ์ไม่ผ่าน ติดบูโร', 'กสิกรปฏิเสธวิภา ธนาคารบอกติดบูโร']) expect(finResultFromText(q), q).toBe('rejected')
  })
  it('เพื่อนลูกค้าแนะนำมา', () => {
    expect(parseLineLead('ลีดใหม่ เพื่อนวิภาชื่อก้อง 0891234567 สนใจ S05', ['S05'])).toMatchObject({ name: 'ก้อง', contact: '0891234567', source: 'referral', note: expect.stringContaining('เพื่อนวิภาแนะนำมา') })
    expect(detectLeadIntent('เพื่อนวิภาชื่อก้อง 0891234567 สนใจ S05').name).toBe('ก้อง')
    expect(parseLeadText('เพื่อนวิภาชื่อก้อง 0891234567 สนใจ S05', ['S05'])).toMatchObject({ name: 'ก้อง', source: 'referral' })
    expect(parseLineLead('ลีดใหม่ สมชาย 0812345678 S07', ['S07'])).toMatchObject({ name: 'สมชาย', source: 'walk-in' })
  })
  it('ถามเจาะเรื่องเดียว', () => {
    expect(custAsk('เลขใบจองวิภา')).toEqual({ who: 'วิภา', topic: 'booked' })
    expect(custAsk('วิภาจองรุ่นอะไรสีอะไร')).toEqual({ who: 'วิภา', topic: 'car' })
    expect(custAskLine('booked', { c: { firstName: 'วิภา' }, b: { bookingNo: 'BK-9', bookingDate: '2026-12-01', status: 'รอรถ' } })).toBe('📝 จอง 01/12/2569 · ใบจอง BK-9')
    expect(T('รถวิภาผูกเลขถังหรือยัง')).toMatchObject({ type: 'find', q: 'วิภา', ask: 'vin' })
    expect(T('ทวงเอกสารวิภา')).toMatchObject({ type: 'findocsgot', q: 'วิภา' })
    expect(T('วิภาวางมัดจำเท่าไหร่')).toMatchObject({ type: 'find', q: 'วิภา', pay: true })
    expect(T('สรุปเรื่องวิภาให้หน่อย')).toMatchObject({ type: 'find', q: 'วิภา' })
    expect(T('เปลี่ยนวันรับรถวิภาเป็น 15/1')).toMatchObject({ type: 'dlvset', q: 'วิภา' })
    expect(T('ยื่นใหม่กับกรุงศรีให้วิภา')).toMatchObject({ type: 'finapply', q: 'วิภา', bank: 'กรุงศรี' })
    expect(T('อาชีพค้าขายใช้เอกสารอะไร').type).toBe('findocs')
    expect(T('ค่าจดทะเบียนเท่าไหร่')).toMatchObject({ type: 'howto', what: 'dayone' })
    expect(T('ข้อความแจ้งวิภาว่าไฟแนนซ์ผ่าน').type).toBe('draft')
    expect(T('ข้อความบอกวิภาว่ารถมาแล้ว')).toMatchObject({ type: 'dlvmsg', here: true, q: 'วิภา' })
  })
  it('LAMI "หามาลี" ชื่อซ้ำไม่เดา', () => {
    const a = { id: '1', firstName: 'มาลี', lastName: 'ก' }, b = { id: '2', firstName: 'มาลี', lastName: 'ข' }
    expect(briefTarget('หามาลี', [a])).toBe(a)
    expect(briefTarget('หามาลี', [a, b])).toBeNull()
    expect(briefTarget('หารถ', [a])).toBeNull()
  })
})
describe('เสียดีล / ใบเสนอ / ฝ่าย (2944)', () => {
  it('ดึงลูกค้ากลับ แจ้งส่งมอบ ลดเพิ่ม', () => {
    expect(normalizeQuery('ยกเลิกเสียดีลวิภา')).toBe('วิภาไม่ได้เสียดีล')
    expect(normalizeQuery('ดึงลูกค้ากลับมา')).not.toContain('ไม่ได้เสียดีล')
    expect(T('เสียดีลวิภา ราคาสู้ไม่ได้')).toEqual({ type: 'lost', q: 'วิภา', reason: 'ราคาสู้ไม่ได้' })
    expect(T('เสียดีลเดือนนี้ กี่คน').type).not.toBe('lost')
    expect(parseNameHandoff('แจ้งฝ่ายส่งมอบ วิภา ขอรับเช้า')).toMatchObject({ who: 'วิภา', dept: 'prep', note: 'ขอรับเช้า' })
    expect(T('แก้ใบเสนอวิภา ลดเพิ่ม 10000')).toMatchObject({ type: 'quotecreate', words: 'วิภา', discount: 10000, more: true })
    expect(T('แก้ใบเสนอวิภา ลด 10000').more).toBeUndefined()
    expect(reuseQuote({ id: 'q', discount: 20000, model: 'S07' }, { discount: 10000, discountMore: true, editLatest: true }).discount).toBe(30000)
    expect(reuseQuote({ id: 'q', discount: 20000, model: 'S07' }, { discount: 10000, editLatest: true }).discount).toBe(10000)
    expect(T('ฟรีประกันชั้น 1 ไหม').type).toBe('promo')
    expect(T('วิภาขอฟรีประกันได้ไหม')).toMatchObject({ type: 'find', q: 'วิภา', ask: 'gift' })
  })
})
