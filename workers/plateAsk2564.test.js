// (v1.0.2564) ลูกค้าถามใน LINE OA "ป้ายทะเบียนได้ยัง" → ตอบจากใบจองที่ส่งมอบแล้ว
import { describe, it, expect, vi } from 'vitest'
import { isPlateAsk, plateAskReply, handleStatusAsk, isStatusAsk } from './statusAsk.js'

const U = 'Uabc'
const D = { id: 'b1', status: 'ส่งมอบแล้ว', custName: 'คุณวิภา สุขใจ', brand: 'DEEPAL', model: 'S07', actualDeliveryDate: '2026-12-01', lineUserId: U, shareToken: 'ABCDEFGHJKLMNPQRSTUVWX' }
describe('plate ask', () => {
  it('detects plate questions only', () => {
    for (const t of ['ป้ายทะเบียนได้ยัง', 'ป้ายขาวมาหรือยังครับ', 'ได้ป้ายเมื่อไหร่', 'ป้ายออกยัง', 'รับป้ายได้เมื่อไหร่']) expect(isPlateAsk(t), t).toBe(true)
    for (const t of ['ป้ายแดงได้ยัง', 'ทำป้ายราคาเท่าไหร่', 'รถมาเมื่อไหร่', 'สวัสดี']) expect(isPlateAsk(t), t).toBe(false)
    expect(isStatusAsk('ป้ายทะเบียนได้ยัง')).toBe(false)
  })
  it('reply text by stage, with track link, no plate number', () => {
    const t = plateAskReply({ mine: [D] })
    expect(t).toContain('คุณวิภา'); expect(t).toContain('กำลังดำเนินการจดทะเบียน'); expect(t).toContain('15/01/2570'); expect(t).toContain('track.html?t=')
    const r = plateAskReply({ mine: [{ ...D, whitePlate: '1กข 1234' }] })
    expect(r).toContain('พร้อมให้รับแล้ว'); expect(r).not.toContain('1234'); expect(r).not.toContain('ภายใน')
    expect(plateAskReply({ mine: [{ ...D, status: 'รอรถ' }] })).toBeNull()
  })
  it('handler answers linked customer, falls through when nothing delivered', async () => {
    const send = vi.fn(async () => true), record = vi.fn()
    const query = async (col, f, eq) => (col === 'bookings' && eq?.[0] === 'lineUserId' ? [D] : [])
    expect(await handleStatusAsk({ enabled: true, userId: U, text: 'ป้ายทะเบียนได้ยังครับ', query, send, record, today: '2026-12-21' })).toBe(true)
    expect(send.mock.calls[0][0]).toContain('ป้ายทะเบียนDEEPAL S07')
    const none = async () => []
    expect(await handleStatusAsk({ enabled: true, userId: U, text: 'ป้ายทะเบียนได้ยัง', query: none, send, today: '2026-12-21' })).toBe(false)
  })
})
