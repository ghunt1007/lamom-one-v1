// (v1.0.2551) ลิงก์ติดตามรถของลูกค้า
import { describe, it, expect, vi } from 'vitest'
import { handleTrackView, handleTrackReply } from './quoteShare.js'
import { publicBooking, bookingShareMessage, bookingTrackUrl } from '../src/utils/bookingShare.js'

const T = 'ABCDEFGHJKLMNPQRSTUVWX'
const B = { id: 'b1', shareToken: T, custName: 'คุณวิภา สุขใจ', phone: '0812345678', brand: 'DEEPAL', model: 'S07', colorOut: 'ขาว', bookingNo: 'BK-1028', salesName: 'สมศรี ใจดี', status: 'รอรถ', bookingDate: '2026-12-01', submitDate: '2026-12-03', approveDate: '2026-12-05', price: 1199000, financeAmount: 900000, notes: 'ภายใน' }
const mk = (b = B) => ({ findBooking: async () => b, patchBooking: vi.fn(async () => true), journeyRows: async () => [B], shop: async () => ({ name: 'โชว์รูม', phone: '021234567' }), notifySeller: vi.fn(async () => true), notifyApp: vi.fn(async () => true), now: Date.parse('2026-12-21T03:00:00Z') })

describe('booking track link (v1.0.2551)', () => {
  it('public data: customer words, no price/phone/notes', () => {
    const p = publicBooking(B, { bookings: [B] })
    const all = JSON.stringify(p)
    expect(all).not.toContain('0812345678'); expect(all).not.toContain('1199000'); expect(all).not.toContain('ภายใน'); expect(all).not.toContain('สุขใจ')
    expect(p).toMatchObject({ name: 'วิภา', car: 'DEEPAL S07', color: 'ขาว', no: 'BK-1028', now: 'รอรถเข้าโชว์รูม', sales: 'สมศรี' })
    expect(p.steps.map(s => s.label)).toEqual(['จองรถ', 'ยื่นขอสินเชื่อ', 'ไฟแนนซ์อนุมัติ', 'รับรถ'])
    expect(p.steps.filter(s => s.done)).toHaveLength(3)
    expect(p.next).toBe('รับรถ')
    expect(bookingShareMessage(B, bookingTrackUrl(T))).toContain('คุณวิภาค่ะ/ครับ ติดตามความคืบหน้า DEEPAL S07')
  })
  it('view counts and hides cancelled', async () => {
    const d = mk()
    const r = await handleTrackView(new URL('https://w/track/view?t=' + T), d, '7.7.7.1')
    expect(r.status).toBe(200); expect(r.body.b.now).toBe('รอรถเข้าโชว์รูม')
    expect(d.patchBooking).toHaveBeenCalledWith('b1', { shareViews: 1, shareLastViewAt: expect.any(String) })
    expect((await handleTrackView(new URL('https://w/track/view?t=' + T), mk({ ...B, status: 'ถอนจอง' }), '7.7.7.1')).status).toBe(410)
    expect((await handleTrackView(new URL('https://w/track/view?t=bad'), mk(), '7.7.7.1')).status).toBe(404)
  })
  it('call-back request tells the seller once per hour', async () => {
    const req = () => new Request('https://w/track/reply', { method: 'POST', body: JSON.stringify({ t: T }) })
    const d = mk()
    expect((await handleTrackReply(req(), d, '7.7.7.2')).body.ok).toBe(true)
    expect(d.notifySeller.mock.calls[0][1]).toContain('📞 โทรกลับเลย: 0812345678')
    expect(d.notifyApp.mock.calls[0][3]).toBe('/crm/bookings?id=b1')
    const d2 = mk({ ...B, trackCallAt: '2026-12-21T02:30:00Z' })
    await handleTrackReply(req(), d2, '7.7.7.3')
    expect(d2.notifySeller).not.toHaveBeenCalled()
  })
})
