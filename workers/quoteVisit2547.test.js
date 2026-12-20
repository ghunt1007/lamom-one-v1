// (v1.0.2547) ลูกค้าเลือกวันนัดดูรถจากหน้าลิงก์ใบเสนอ → ลงนัดทดลองขับ + แจ้งเซลส์
import { describe, it, expect, vi } from 'vitest'
import { handleQuoteReply, handleQuoteView } from './quoteShare.js'

const T = 'ABCDEFGHJKLMNPQRSTUVWX'
const Q = { id: 'q1', shareToken: T, customerName: 'วิภา', phone: '0812345678', vehicleLabel: 'S07', salesperson: 'สมศรี', status: 'sent' }
const now = Date.parse('2026-12-21T03:00:00Z')
const mk = (q = Q) => ({ findByToken: async () => q, patch: vi.fn(async () => true), notifySeller: vi.fn(async () => true), createVisit: vi.fn(async () => true), closedDays: async () => ['2026-12-31'], shop: async () => ({}), now, today: '2026-12-21' })
const req = b => new Request('https://w.dev/quote/reply', { method: 'POST', body: JSON.stringify(b) })

describe('quote link visit date (v1.0.2547)', () => {
  it('books a test drive on the chosen day and tells the seller', async () => {
    const d = mk()
    const r = await handleQuoteReply(req({ t: T, act: 'visit', date: '2026-12-23', time: '14:00' }), d, '9.9.9.1')
    expect(r.body).toMatchObject({ ok: true, when: '23/12/2026 14:00' })
    expect(d.createVisit).toHaveBeenCalledWith(Q, expect.objectContaining({ date: '2026-12-23', time: '14:00' }))
    expect(d.patch).toHaveBeenCalledWith('q1', { shareReply: { act: 'visit', at: expect.any(String), date: '2026-12-23', time: '14:00' } })
    expect(d.notifySeller.mock.calls[0][1]).toContain('ลงนัดทดลองขับให้แล้ว')
  })
  it('rejects closed / past / odd time; no date = just a call-back request', async () => {
    expect((await handleQuoteReply(req({ t: T, act: 'visit', date: '2026-12-31', time: '10:00' }), mk(), '9.9.9.2')).body.error).toContain('โชว์รูมปิด')
    expect((await handleQuoteReply(req({ t: T, act: 'visit', date: '2026-12-01', time: '10:00' }), mk(), '9.9.9.2')).status).toBe(400)
    expect((await handleQuoteReply(req({ t: T, act: 'visit', date: '2026-12-23', time: '22:00' }), mk(), '9.9.9.2')).status).toBe(400)
    const d = mk()
    expect((await handleQuoteReply(req({ t: T, act: 'visit' }), d, '9.9.9.3')).body).toEqual({ ok: true, act: 'visit' })
    expect(d.createVisit).not.toHaveBeenCalled()
  })
  it('view returns closed days and the earlier chosen time', async () => {
    const r = await handleQuoteView(new URL('https://w.dev/quote/view?t=' + T + '&p=1'), mk({ ...Q, shareReply: { act: 'visit', at: '2026-12-21T02:00:00Z', date: '2026-12-23', time: '14:00' } }), '9.9.9.4')
    expect(r.body).toMatchObject({ closed: ['2026-12-31'], replied: 'visit', replyWhen: '2026-12-23 14:00' })
  })
})
