// (v1.0.2588) ลูกค้าให้คะแนนการบริการในหน้าติดตามรถหลังรับรถ
import { describe, it, expect, vi } from 'vitest'
import { handleTrackReply } from './quoteShare.js'
import { publicBooking, canRate, cleanRating, ratingText } from '../src/utils/bookingShare.js'

const T = 'ABCDEFGHJKLMNPQRSTUVWX'
const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
const B = { id: 'b1', shareToken: T, custName: 'คุณวิภา สุขใจ', phone: '0812345678', model: 'S07', bookingNo: 'BK-1028', salesName: 'สมศรี ใจดี', status: 'ส่งมอบแล้ว', actualDeliveryDate: today, customerId: 'c1' }
const mk = (b = B) => ({ findBooking: async () => b, patchBooking: vi.fn(async () => true), addCsat: vi.fn(async () => true), notifySeller: vi.fn(async () => true), notifyOwner: vi.fn(async () => true), notifyApp: vi.fn(async () => true), today: '2026-12-21', now: Date.now() })
const post = (d, body, ip) => handleTrackReply(new Request('https://w/track/reply', { method: 'POST', body: JSON.stringify({ t: T, ...body }) }), d, ip)

describe('track rating (v1.0.2588)', () => {
  it('only delivered, once, within 90 days', () => {
    expect(canRate(B)).toBe(true)
    expect(canRate({ ...B, status: 'รอรถ' })).toBe(false)
    expect(canRate({ ...B, rated: { score: 4 } })).toBe(false)
    expect(canRate({ ...B, actualDeliveryDate: '2025-01-01' })).toBe(false)
    expect(publicBooking(B).rate).toBe(true)
    expect(publicBooking({ ...B, rated: { score: 4, comment: 'ลับ' } })).toMatchObject({ rated: 4 })
    expect(JSON.stringify(publicBooking({ ...B, rated: { score: 4, comment: 'ลับ' } }))).not.toContain('ลับ')
    expect(publicBooking({ ...B, status: 'รอรถ' }).rate).toBeUndefined()
  })
  it('cleanRating validates score and trims comment', () => {
    expect(cleanRating(0)).toBe(null); expect(cleanRating(6)).toBe(null); expect(cleanRating('x')).toBe(null); expect(cleanRating(3.5)).toBe(null)
    expect(cleanRating(5, '<b>ดีมาก</b>')).toEqual({ score: 5, comment: 'b ดีมาก /b' })
    expect(cleanRating(4, 'ก'.repeat(500)).comment.length).toBe(200)
  })
  it('text: low score asks to call back with phone', () => {
    expect(ratingText(B, { score: 2, comment: 'รอนาน' })).toMatch(/⚠️.*2\/5[\s\S]*รอนาน[\s\S]*0812345678/)
    expect(ratingText(B, { score: 5, comment: '' })).toContain('แนะนำเพื่อน')
  })
  it('saves csat, patches booking, notifies seller; low score notifies owner', async () => {
    const d = mk()
    const r = await post(d, { act: 'rate', score: 2, comment: 'รอรถนาน' }, '7.7.7.1')
    expect(r.body).toEqual({ ok: true, score: 2 })
    expect(d.patchBooking.mock.calls[0][1].rated).toMatchObject({ score: 2, comment: 'รอรถนาน' })
    expect(d.addCsat.mock.calls[0][0]).toMatchObject({ customer: 'คุณวิภา สุขใจ', csat: 2, source: 'track', bookingId: 'b1', date: '2026-12-21', comment: 'รอรถนาน' })
    expect(d.notifySeller).toHaveBeenCalledWith('สมศรี ใจดี', expect.stringContaining('2/5'), [{ label: '✅ โทรแล้ว', text: 'โทรแล้ว วิภา' }])
    expect(d.notifyOwner).toHaveBeenCalled()
    const d2 = mk(); await post(d2, { act: 'rate', score: 5 }, '7.7.7.2')
    expect(d2.notifyOwner).not.toHaveBeenCalled()
  })
  it('rejects bad score, not delivered, already rated', async () => {
    expect((await post(mk(), { act: 'rate', score: 9 }, '7.7.7.3')).status).toBe(400)
    expect((await post(mk({ ...B, status: 'รอรถ' }), { act: 'rate', score: 4 }, '7.7.7.4')).status).toBe(400)
    const d = mk({ ...B, rated: { score: 4 } }); const r = await post(d, { act: 'rate', score: 1 }, '7.7.7.5')
    expect(r.body.already).toBe(true); expect(d.patchBooking).not.toHaveBeenCalled()
  })
  it('long Thai comment fits body limit', async () => {
    const r = await post(mk(), { act: 'rate', score: 4, comment: 'ดี'.repeat(100) }, '7.7.7.6')
    expect(r.status).toBe(200)
  })
})

describe('review link after high rating (v1.0.2590)', () => {
  it('4–5 stars returns shop review url; low score does not', async () => {
    const shop = async () => ({ name: 'โชว์รูม', reviewUrl: 'https://g.page/r/abc/review' })
    const d = { ...mk(), shop }
    expect((await post(d, { act: 'rate', score: 5 }, '7.7.8.1')).body.review).toBe('https://g.page/r/abc/review')
    const d2 = { ...mk(), shop }
    expect((await post(d2, { act: 'rate', score: 3 }, '7.7.8.2')).body.review).toBeUndefined()
  })
})
