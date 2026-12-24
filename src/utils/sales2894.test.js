import { describe, it, expect } from 'vitest'
import { salesPhraseRewrite as r, isAskingAbout } from './salesPhrase.js'
import { parseOpsSpec } from './opsQuestions.js'
import { parseLamiCommand } from './lamiCommands.js'
describe('v1.0.2894', () => {
  it.each([['วิภาโอนเงินมาเมื่อไหร่', 'วิภาจ่ายมาแล้วเท่าไหร่'], ['สลิปวิภาเท่าไหร่', 'วิภาจ่ายมาแล้วเท่าไหร่'], ['บัตรวิภาหมดอายุเมื่อไหร่', 'วิภาบัตรหมดอายุเมื่อไหร่'], ['สรุปเอกสารวิภา', 'วิภาส่งเอกสารอะไรมาบ้าง'], ['วิภาอนุมัติกี่งวด', 'วิภาไฟแนนซ์ผ่านยัง'], ['ใบเสนอของคู่แข่งล่าสุด', 'ราคาคู่แข่งเท่าไหร่']])('%s', (a, b) => expect(r(a)).toBe(b))
  it.each(['เบิกที่ขอไปอนุมัติหรือยัง', 'ส่วนลดอนุมัติหรือยัง', 'ใบเสนอคู่แข่งแพงกว่า', 'ลูกค้าจ่ายเงินเมื่อไหร่'])('ไม่แตะ %s', t => expect(r(t)).toBeNull())
  it('คำถามไม่ใช่โน้ต', () => {
    for (const t of ['ต้องเซ็นสัญญาเมื่อไหร่', 'ตัดสินใจหรือยัง', 'มีลูกกี่คน?', 'ชอบสีอะไรครับ']) expect(isAskingAbout(t), t).toBe(true)
    for (const t of ['ถามว่าผ่อนเท่าไหร่', 'มีลูก 2 คน', 'ขอคิดก่อน', 'ยังไม่ตัดสินใจ', 'อยากรู้ว่าได้รถเมื่อไหร่']) expect(isAskingAbout(t), t).toBe(false)
  })
  it('LAMI', () => {
    const C = [{ id: 'a', firstName: 'วิภา', lastName: 'ทดสอบ' }]
    expect(parseLamiCommand('วิภาต้องเซ็นสัญญาเมื่อไหร่', C, '2026-12-23')).toEqual([]); expect(parseLamiCommand('วิภาจะเซ็นสัญญาวันศุกร์', C, '2026-12-23').length).toBeGreaterThan(0)
    expect(parseOpsSpec('สีไหนขายดี')).toEqual({ kind: 'topcolor', period: '90d' }); expect(parseOpsSpec('เงินเดือน 30000 มีภาระ 8000 ผ่อนได้เท่าไหร่')).toBeNull(); expect(parseOpsSpec('S05 ค่าไฟเดือนละเท่าไหร่')).toBeNull()
  })
})
