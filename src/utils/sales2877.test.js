// (v1.0.2877) ผลคุย+วันโทรกลับ · รถถึงแล้ว · นัดทดลองขับพร้อมรุ่น
import { describe, it, expect } from 'vitest'
import { salesPhraseRewrite as R } from './salesPhrase.js'
import { parseCarHereCmd, carHereText, pickBookingsForTrack } from './bookingShare.js'
import { suggestNextDue, callbackDay } from './nextFollowup.js'
import { parseQuoteResult } from './quoteResultCmd.js'
import { parseLamiCommand } from './lamiCommands.js'
import { parseLineCommand, parseTdBooking } from '../../workers/daily-report.js'
import { parseCallDone } from '../../workers/callDoneCmd.js'

const T = '2026-12-23' // พุธ
describe('คุยแล้วให้โทรอีกที', () => {
  it('เขียนใหม่เป็น "โทรแล้ว" พร้อมวันนัด', () => {
    expect(R('วิภาขอคิดดูก่อน โทรอีกทีศุกร์หน้า')).toBe('โทรแล้ว วิภา ขอคิดดูก่อน โทรกลับ ศุกร์หน้า')
    expect(parseLineCommand(R('วิภาติดประชุม โทรกลับ 4 โมง'))).toMatchObject({ type: 'touch', q: 'วิภา', when: 'วันนี้' })
    expect(parseLineCommand(R('วิภาติดธุระ ค่อยโทรพรุ่งนี้บ่าย 2'))).toMatchObject({ type: 'touch', q: 'วิภา', when: 'พรุ่งนี้' })
    expect(R('วิภาขอคิดดูก่อน')).toBeNull()
  })
  it('บอกแต่เวลา = วันนี้ถ้ายังไม่เลย', () => {
    expect(callbackDay('16:00', T, new Date('2026-12-23T05:00:00Z'))).toBe(T)
    expect(callbackDay('16:00', T, new Date('2026-12-23T10:00:00Z'))).toBe('2026-12-24')
    expect(parseCallDone('วิภาให้โทรกลับ 4 โมง')).toMatchObject({ q: 'วิภา', when: 'วันนี้' })
    expect(parseCallDone('วิภาไม่ว่าง')).toMatchObject({ when: 'พรุ่งนี้' })
  })
  it('ศุกร์หน้า = สัปดาห์หน้า ทั้งแอปและ LINE', () => {
    expect(suggestNextDue('นัดศุกร์หน้า', T).dueDate).toBe('2027-01-01')
    expect(suggestNextDue('นัดศุกร์นี้', T).dueDate).toBe('2026-12-25')
    expect(suggestNextDue('อาทิตย์หน้า', T).dueDate).toBe('2026-12-30')
  })
  it('คำว่า "หน้า" ท้ายโน้ตไม่ถูกตัด', () => expect(parseQuoteResult('วิภาขอคิดดูก่อน สัปดาห์หน้า')).toMatchObject({ act: 'think', note: 'สัปดาห์หน้า', days: 7 }))
})
describe('รถถึงแล้ว', () => {
  it('จับชื่อลูกค้า ไม่จับรถในสต็อก', () => {
    for (const s of ['รถวิภามาถึงแล้ว', 'แจ้งวิภาว่ารถมาแล้ว', 'วิภา รถมาแล้ว', 'รถของคุณวิภาถึงแล้ว']) expect(parseCarHereCmd(s)).toEqual({ q: 'วิภา' })
    for (const s of ['รถมาแล้วกี่คัน', 'รถ S07 มาแล้ว', 'รถใหม่มาแล้ว', 'รถสีขาวมาแล้ว', 'รถมาแล้ว', 'รถวิภามาแล้วหรือยัง', 'ลูกค้ารถมาแล้ว']) expect(parseCarHereCmd(s)).toBeNull()
    expect(parseLineCommand('รถวิภามาถึงแล้ว')).toMatchObject({ type: 'dlvmsg', here: true, q: 'วิภา' })
  })
  it('ข้อความบอกวันนัดเป็น พ.ศ. ถ้ามี', () => {
    expect(carHereText({ custName: 'วิภา ใจดี', brand: 'DEEPAL', model: 'S07', deliveryDate: '2026-12-28' })).toMatch(/คุณวิภา รถ DEEPAL S07 .*\n.*28\/12\/2569/)
    expect(carHereText({ custName: 'วิภา', model: 'S07' })).toMatch(/สะดวกมารับรถวันไหน/)
  })
  it('ชื่อต้นตรงเป๊ะมาก่อน', () => expect(pickBookingsForTrack([{ custName: 'วิภาดา ก' }, { custName: 'นางวิภา ข' }], 'วิภา').map(b => b.custName)).toEqual(['นางวิภา ข']))
})
describe('นัดทดลองขับ / ส่งมอบ / ถามสั้นๆ', () => {
  it('แยกรุ่นออกจากชื่อ', () => {
    for (const s of ['ทดลองขับวิภาพรุ่งนี้ 10 โมง S07', 'นัดทดลองขับวิภา S07 พรุ่งนี้ 10:00']) expect(parseLineCommand(R(s))).toMatchObject({ type: 'tdbook', q: 'วิภา', model: 'S07', when: 'พรุ่งนี้', time: '10:00' })
    expect(parseTdBooking('นัดทดลองขับ วิภา ใจดี 28/12 14:00')).toEqual({ q: 'วิภา ใจดี', when: '28/12', time: '14:00' })
    expect(R('ทดลองขับวันนี้มีใครบ้าง')).toBeNull()
  })
  it('ประโยคอื่น', () => {
    expect(R('ส่งมอบวิภาเรียบร้อย')).toBe('วิภาส่งมอบแล้ว')
    expect(R('ส่งใบเสนอให้วิภาทางไลน์')).toBe('ส่งใบเสนอให้วิภา')
    expect(R('ใครมีโอกาสซื้อมากสุด')).toBe('ใครน่าจะปิดได้เดือนนี้')
    expect(R('เหลืออีกกี่คันถึงเป้า')).toBe('เป้าเดือนนี้')
    expect(R('S07 ลดได้สุดเท่าไหร่')).toBe('โปร S07')
    expect(R('ใครยังไม่ตอบ')).toBe('ลูกค้าคนไหนเงียบไปนาน')
  })
  it('ซื้อยี่ห้ออื่นแล้ว = เสียดีล', () => expect(parseLamiCommand('วิภาไปซื้อ BYD แล้ว', [{ id: 'a', firstName: 'วิภา' }], T)[0]).toMatchObject({ kind: 'lost' }))
})
