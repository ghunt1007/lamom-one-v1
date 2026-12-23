import { describe, it, expect } from 'vitest'
import { pickCustomerForDoc } from './docReader.js'
import { bareName, nearName } from './personKey.js'
import { bookingFormCheck } from './docReader.js'
import { stripTitle } from '../../workers/greetName.js'
import { cleanOthers } from './multiDoc.js'

const C = [{ id: 'a', firstName: 'สมชาย', lastName: 'ดีมาก', phone: '0811111111' }, { id: 'b', firstName: 'มานะ', lastName: 'ใจดี', phone: '0822222222' }, { id: 'c', firstName: 'มานะ', lastName: 'สุขใจ', phone: '0833333333' },
  { id: 'd', firstName: 'Somsak', lastName: 'Jaidee', phone: '0844444444' }, { id: 'e', firstName: 'กมลชนก', lastName: '', nickname: 'นก', phone: '0855555555' }, { id: 'f', firstName: 'บริษัท เอบีซี จำกัด', phone: '021234567' }]
const pick = (name, phone = '') => { const m = pickCustomerForDoc(C, { name, phone }); return (m.sure ? '!' : '') + m.candidates.map(x => x.id).join('') }
describe('จับคู่ลูกค้าจากเอกสาร', () => {
  it('เบอร์ของคนหนึ่ง ชื่อเต็มของอีกคน → ให้เลือกเอง', () => { expect(pick('มานะ ใจดี', '0811111111')).toBe('ba') })
  it('ของเดิมยังมั่นใจเหมือนเดิม', () => {
    expect(pick('', '0811111111')).toBe('!a'); expect(pick('สมชาย', '0811111111')).toBe('!a'); expect(pick('วิชัย คนใหม่', '0811111111')).toBe('!a')
    expect(pick('นายมานะ ใจดี')).toBe('!b'); expect(pick('มานะ ใจดี', '0822222223')).toBe('!b'); expect(pick('มานะ')).toBe('bc')
  })
  it('คำนำหน้าอังกฤษ / น.ส. / บริษัท', () => {
    expect(pick('MR. SOMSAK JAIDEE')).toBe('!d'); expect(pick('Miss Somsak Jaidee')).toBe('!d'); expect(pick('บจก. เอบีซี')).toBe('!f')
    expect(pick('น.ส. กมลชนก แสงทอง')).toBe('e'); expect(pick('ว่าที่ ร.ต. มานะ ใจดี')).toBe('!b')
  })
  it('AI อ่านเพี้ยนตัวเดียว → เสนอให้เลือก ไม่บันทึกเอง', () => { expect(pick('มานา ใจดี')).toBe('b'); expect(pick('สมชาย ดึมาก')).toBe('a'); expect(nearName('มานะ ใจดี', 'มานี สุขใจ')).toBe(false) })
  it('ชื่อจริงที่ขึ้นต้นคล้ายคำนำหน้าไม่ถูกตัด', () => {
    for (const n of ['คุณากร ใจดี', 'นายิกา สุข', 'Drew Lee', 'Missy Lee', 'Msomi Lee', 'ดรุณี มาก', 'สมจิต ดี', 'พรทิพย์ ดี', 'จ.เจริญ ดี']) expect(bareName(n)).toBe(n)
    expect(bareName('คุณนายสมชาย ดี')).toBe('สมชาย ดี'); expect(stripTitle('คุณากร ใจดี')).toBe('คุณากร ใจดี'); expect(bareName('')).toBe('')
  })
})

describe('คำนำหน้าอังกฤษในเอกสารอื่น', () => {
  it('ใบจองเทียบเจ้าของด้วยชื่อเดียวกัน แม้คำนำหน้าต่างกัน', () => {
    const bk = [{ id: '1', bookingNo: 'B1', custName: 'Somsak Jaidee', status: 'รอส่งมอบ', bookingDate: '2026-12-01', model: 'S05' }]
    expect(bookingFormCheck({ model: 'S05' }, { id: 'x', firstName: 'MR. SOMSAK', lastName: 'JAIDEE' }, bk)?.booking?.id).toBe('1')
  })
  it('เอกสารสองหน้า ชื่ออ่านเพี้ยนตัวเดียว = คนเดียวกัน ไม่แยกเป็นคนละฉบับ', () => {
    const cats = { customer_doc: {}, other: {} }
    expect(cleanOthers([{ category: 'customer_doc', title: 'สลิปเงินเดือน', who: 'นายมานะ ใจดื' }], 'customer_doc', cats, { who: 'มานะ ใจดี' })).toEqual([])
    expect(cleanOthers([{ category: 'customer_doc', title: 'สลิปเงินเดือน', who: 'นายวิชัย ใจดี' }], 'customer_doc', cats, { who: 'มานะ ใจดี' }).length).toBe(1)
  })
})
