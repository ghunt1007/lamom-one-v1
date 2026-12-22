// (v1.0.2576) ลูกค้าใน LINE OA ขอใบเสนอราคาอีกที → ลิงก์ใบล่าสุด
import { describe, it, expect, vi } from 'vitest'
import { isQuoteAsk, quoteAskReply, handleStatusAsk } from './statusAsk.js'

const T = 'ABCDEFGHJKLMNPQRSTUVWX'
describe('quote ask', () => {
  it('detects', () => {
    for (const t of ['ขอใบเสนอราคาอีกที', 'ส่งใบเสนอราคาให้หน่อยครับ', 'ใบเสนอราคาอยู่ไหน', 'ขอลิงก์ใบเสนอราคา', 'เสนอราคาใหม่หน่อย']) expect(isQuoteAsk(t), t).toBe(true)
    for (const t of ['ราคาเท่าไหร่', 'รถมาเมื่อไหร่', 'อยากได้ใบเสนอราคารุ่น S05 ราคาเท่าไหร่ ผ่อนเดือนละเท่าไหร่']) expect(isQuoteAsk(t), t).toBe(false)
  })
  it('replies newest open quote with link', () => {
    const rows = [
      { id: 'a', customerName: 'คุณวิภา สุขใจ', vehicleLabel: 'S05', status: 'sent', shareToken: T, createdDate: '2026-12-10', validUntil: '2027-01-09' },
      { id: 'b', customerName: 'คุณวิภา สุขใจ', vehicleLabel: 'S07', status: 'sent', shareToken: T.replace('A', 'Z'), createdDate: '2026-12-18', validUntil: '2027-01-17' },
      { id: 'c', vehicleLabel: 'X', status: 'rejected', shareToken: T, createdDate: '2026-12-20' },
    ]
    const t = quoteAskReply(rows, { name: 'วิภา', today: '2026-12-21' })
    expect(t).toContain('คุณวิภา'); expect(t).toContain('S07'); expect(t).toContain('quote.html?t=Z'); expect(t).toContain('17/01/2570'); expect(t).toContain('ตารางเทียบ')
    expect(quoteAskReply([{ status: 'sent', createdDate: '2026-12-01' }])).toBeNull()
  })
  it('handler: only linked customers', async () => {
    const send = vi.fn(async () => true)
    const query = async (col, f, eq) => col === 'customers' ? [{ id: 'c1', firstName: 'วิภา', lineUserId: 'U1' }] : col === 'quotations' && eq?.[1] === 'c1' ? [{ id: 'a', customerId: 'c1', vehicleLabel: 'S07', status: 'sent', shareToken: T, createdDate: '2026-12-18' }] : []
    expect(await handleStatusAsk({ enabled: true, userId: 'U1', text: 'ขอใบเสนอราคาอีกทีครับ', query, send, today: '2026-12-21' })).toBe(true)
    expect(send.mock.calls[0][0]).toContain('quote.html?t=' + T)
    expect(await handleStatusAsk({ enabled: true, userId: 'U2', text: 'ขอใบเสนอราคาอีกที', query: async () => [], send, today: '2026-12-21' })).toBe(false)
  })
})
