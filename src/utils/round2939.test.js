import { describe, it, expect } from 'vitest'
import { festivalAsk, festivalAnswer } from './festivalTemplates.js'
import { parseLamiCommand } from './lamiCommands.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const T = '2026-12-24'
describe('ข้อความเทศกาลพร้อมส่ง', () => {
  it('จับคำถาม + ชื่อลูกค้า', () => {
    for (const q of ['ข้อความปีใหม่ส่งลูกค้า', 'ร่างข้อความอวยพรปีใหม่', 'ขอคำอวยพรปีใหม่']) expect(parseLineCommand(q), q).toMatchObject({ kind: 'greeting', spec: { fest: 'newyear', cust: '' } })
    expect(festivalAsk('ข้อความอวยพรปีใหม่ให้มานะ')).toEqual({ fest: 'newyear', cust: 'มานะ' })
    for (const q of ['ร้านหยุดปีใหม่วันไหน', 'โปรปีใหม่', 'ข้อความตามมานะ', 'ปีใหม่นี้ใครส่งมอบ']) expect(festivalAsk(q), q).toBeNull()
  })
  it('ใช้ชื่อร้านจริง ปีถูก ไม่เหลือ ครับ/ค่ะ', () => {
    const { text } = festivalAnswer({ fest: 'newyear', cust: 'มานะ' }, [{ nameTh: 'ร้านทดสอบ' }], T)
    expect(text).toContain('2570'); expect(text).toContain('ร้านทดสอบ'); expect(text).toContain('คุณมานะ'); expect(text).not.toContain('ครับ/ค่ะ')
  })
})
describe('แจ้งฝ่ายจาก LAMI', () => {
  it('ใบสั่งงานถูกฝ่าย ถูกคน', () => {
    expect(parseLamiCommand('แจ้งการเงิน มานะ โอนแล้ว', [], T)[0]).toMatchObject({ kind: 'handoff', who: 'มานะ', dept: 'finance' })
    expect(parseLamiCommand('ด่วน BK-1003 ขอรับรถศุกร์', [], T)[0]).toMatchObject({ kind: 'handoff', bookingNo: 'BK-1003', on: true })
    expect(parseLamiCommand('แจ้งผู้จัดการ ลูกค้าขอคุยด้วย', [], T)[0]).toMatchObject({ kind: 'handoff', boss: true })
    expect(parseLamiCommand('แจ้งประกันหรือยัง', [], T)).toEqual([])
  })
  it('ขอลดอีก = ขอส่วนลด', () => expect(parseLineCommand('มานะขอลดอีก 10000')).toMatchObject({ type: 'discreq', customer: 'มานะ', amount: 10000 }))
})
