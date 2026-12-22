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
    expect(d.notifySeller.mock.calls[0][2]).toEqual([{ label: '✅ โทรแล้ว', text: 'โทรแล้ว ' + String(B.custName).replace(/^คุณ\s*/, '').split(/\s+/)[0] }]) // v1.0.2587
    expect(d.notifyApp.mock.calls[0][3]).toBe('/crm/bookings?id=b1')
    const d2 = mk({ ...B, trackCallAt: '2026-12-21T02:30:00Z' })
    await handleTrackReply(req(), d2, '7.7.7.3')
    expect(d2.notifySeller).not.toHaveBeenCalled()
  })
})

import { runStatusLine } from './lineLink.js'
describe('auto status LINE carries the track link (v1.0.2552)', () => {
  it('creates a token once and appends link; delivered = no link', async () => {
    const marks = [], pushes = []
    const bk = [
      { id: 'x1', status: 'รอรถ', custName: 'วิภา', model: 'S07', lineUserId: 'U0123456789abcdef', statusLineSent: 'รอผลไฟแนนซ์' },
      { id: 'x2', status: 'รอส่งมอบ', custName: 'มานะ', model: 'S07', lineUserId: 'U0123456789abcdee', statusLineSent: 'รอรถ', shareToken: T },
      { id: 'x3', status: 'ส่งมอบแล้ว', custName: 'ปิติ', model: 'S07', lineUserId: 'U0123456789abcded', statusLineSent: 'รอส่งมอบ' },
    ]
    const r = await runStatusLine({ enabled: true, listBookings: async () => bk, listCustomers: async () => [], pushLine: async (to, text) => { pushes.push(text); return true }, mark: async (id, f) => { marks.push([id, f]); return true } })
    expect(r.sent).toBe(3)
    expect(marks[0][1].shareToken.stringValue).toMatch(/^[A-Za-z0-9]{22}$/)
    expect(pushes[0]).toContain('📦 ติดตามความคืบหน้ารถได้ตลอด: https://lamom-one.pages.dev/track.html?t=' + marks[0][1].shareToken.stringValue)
    expect(marks[1][1].shareToken).toBeUndefined(); expect(pushes[1]).toContain('track.html?t=' + T)
    expect(pushes[2]).not.toContain('track.html')
  })
})

import { parseLineCommand, lineTrackLink } from './daily-report.js'
import { afterEach } from 'vitest'
describe('LINE ลิงก์ติดตามรถ (v1.0.2553)', () => {
  afterEach(() => vi.unstubAllGlobals())
  const fsDoc = (id, o) => ({ document: { name: `p/bookings/${id}`, fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }])) } })
  it('parses', () => {
    expect(parseLineCommand('ลิงก์ติดตามรถ วิภา')).toMatchObject({ type: 'tracklink', q: 'วิภา' })
    expect(parseLineCommand('ส่งลิงค์ติดตาม BK-1028')).toMatchObject({ type: 'tracklink', q: 'BK-1028' })
    expect(parseLineCommand('ลิงก์สถานะรถ 0812345678')).toMatchObject({ type: 'tracklink', q: '0812345678' })
  })
  it('creates a token and replies with message box; scoped to seller', async () => {
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => { calls.push({ url: String(url), init }); return String(url).endsWith(':runQuery') ? new Response(JSON.stringify([fsDoc('b1', { bookingNo: 'BK-1028', custName: 'วิภา สุขใจ', phone: '0812345678', brand: 'DEEPAL', model: 'S07', status: 'รอรถ', salesName: 'สมศรี', bookingDate: '2026-12-01' }), fsDoc('b2', { bookingNo: 'BK-1029', custName: 'วิภา เก่า', status: 'ถอนจอง', salesName: 'สมศรี' })])) : new Response('{}') }))
    const r = await lineTrackLink({ FIREBASE_PROJECT_ID: 'p' }, 't', { q: 'BK1028' }, 'สมศรี')
    expect(r).toContain('📦 ลิงก์ติดตามรถ วิภา สุขใจ · BK-1028 · รอรถ'); expect(r).toMatch(/track\.html\?t=[A-Za-z0-9]{22}/)
    expect(calls.some(c => c.init.method === 'PATCH' && c.url.includes('/bookings/b1?'))).toBe(true)
    expect(await lineTrackLink({ FIREBASE_PROJECT_ID: 'p' }, 't', { q: 'วิภา' }, '')).toContain('วิภา สุขใจ')
    expect(await lineTrackLink({ FIREBASE_PROJECT_ID: 'p' }, 't', { q: 'วิภา' }, 'มานะ')).toContain('🔍 ไม่พบใบจอง')
  })
})

import { trackDocsMissing } from '../src/utils/bookingShare.js'
describe('track page lists finance docs still needed (v1.0.2554)', () => {
  const apps = [{ id: 'f1', customerId: 'c1', status: 'submitted', occupation: 'พนักงานบริษัท', documents: ['บัตรประชาชน'], submittedDate: '2026-12-02' }]
  it('only while waiting on finance', async () => {
    const m = trackDocsMissing({ ...B, customerId: 'c1', status: 'รอผลไฟแนนซ์' }, apps)
    expect(m.length).toBeGreaterThan(0); expect(m).not.toContain('บัตรประชาชน')
    expect(trackDocsMissing({ ...B, customerId: 'c1', status: 'รอรถ' }, apps)).toEqual([])
    expect(trackDocsMissing({ ...B, customerId: 'c1', status: 'รอผลไฟแนนซ์' }, [{ ...apps[0], status: 'approved' }])).toEqual([])
    const r = await handleTrackView(new URL('https://w/track/view?t=' + T + '&p=1'), { ...mk({ ...B, customerId: 'c1', status: 'รอผลไฟแนนซ์' }), finApps: async () => apps }, '7.7.7.9')
    expect(r.body.b.docs).toEqual(m)
  })
})

import { statusAskReply } from './statusAsk.js'
describe('LINE OA "รถถึงไหนแล้ว" answer carries the track link (v1.0.2558)', () => {
  it('only when the booking already has one', () => {
    expect(statusAskReply({ mine: [{ ...B, status: 'ตัดตัวเลขรอส่งมอบ' }], today: '2026-12-21' })).toContain('track.html?t=' + T)
    expect(statusAskReply({ mine: [{ ...B, status: 'ตัดตัวเลขรอส่งมอบ', shareToken: '' }], today: '2026-12-21' })).not.toContain('track.html')
  })
})

describe('LINE invite on public pages (v1.0.2559)', () => {
  it('track page offers LINE button when booking not linked, not on preview', async () => {
    const d = { ...mk(), lineInvite: vi.fn(async () => 'https://line.me/R/oaMessage/@abc/?x') }
    const r = await handleTrackView(new URL('https://w/track/view?t=' + T), d, '7.7.8.1')
    expect(r.body.line).toMatch(/^https:\/\/line\.me\//)
    expect(d.lineInvite).toHaveBeenCalledWith('bookings', expect.objectContaining({ id: 'b1' }))
    const p = await handleTrackView(new URL('https://w/track/view?p=1&t=' + T), d, '7.7.8.2')
    expect(p.body.line).toBeUndefined()
  })
  it('failing invite never breaks the page', async () => {
    const d = { ...mk(), lineInvite: vi.fn(async () => { throw new Error('x') }) }
    const r = await handleTrackView(new URL('https://w/track/view?t=' + T), d, '7.7.8.3')
    expect(r.status).toBe(200); expect(r.body.line).toBeUndefined()
  })
})

describe('refer-a-friend after delivery (v1.0.2563)', () => {
  it('only delivered bookings get a referral link, not on preview', async () => {
    const referInvite = vi.fn(async () => 'https://lamom-one.pages.dev/lead.html?ref=RABCDE')
    const d = { ...mk({ ...B, status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-15' }), referInvite }
    const r = await handleTrackView(new URL('https://w/track/view?t=' + T), d, '7.7.9.1')
    expect(r.body.refer).toContain('ref=RABCDE')
    expect((await handleTrackView(new URL('https://w/track/view?p=1&t=' + T), d, '7.7.9.2')).body.refer).toBeUndefined()
    const notYet = { ...mk(), referInvite }
    expect((await handleTrackView(new URL('https://w/track/view?t=' + T), notYet, '7.7.9.3')).body.refer).toBeUndefined()
    expect(referInvite).toHaveBeenCalledTimes(1)
  })
})

import { plateStatus } from '../src/utils/bookingShare.js'
describe('plate status after delivery (v1.0.2564)', () => {
  const D = { ...B, status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-01' }
  it('steps through registration → ready → received, no plate number out', () => {
    expect(plateStatus(B)).toBeNull()
    expect(plateStatus(D)).toEqual({ text: 'กำลังดำเนินการจดทะเบียน', by: '2027-01-15' })
    expect(plateStatus({ ...D, registration: '2026-12-10' }).text).toContain('จดทะเบียนแล้ว')
    expect(plateStatus({ ...D, whitePlate: '1กข 1234' })).toMatchObject({ ready: true })
    expect(JSON.stringify(publicBooking({ ...D, whitePlate: '1กข 1234' }))).not.toContain('1234')
    expect(plateStatus({ ...D, whitePlate: 'x', whitePlateReceived: 'Y' })).toMatchObject({ done: true })
    expect(publicBooking(D).plate.text).toBe('กำลังดำเนินการจดทะเบียน')
    expect(publicBooking(B).plate).toBeUndefined()
  })
})

describe('customer picks delivery date (v1.0.2569)', () => {
  const R = { ...B, status: 'รอส่งมอบ', deliveryDate: '' }
  const req = body => new Request('https://w/track/reply', { method: 'POST', body: JSON.stringify({ t: T, ...body }) })
  it('view offers picker only when car ready and no date', async () => {
    expect((await handleTrackView(new URL('https://w/track/view?t=' + T), mk(R), '7.7.10.1')).body.b.pick).toBe(true)
    expect((await handleTrackView(new URL('https://w/track/view?t=' + T), mk({ ...R, deliveryDate: '2026-12-28' }), '7.7.10.2')).body.b.pick).toBeUndefined()
    expect((await handleTrackView(new URL('https://w/track/view?t=' + T), mk(B), '7.7.10.3')).body.b.pick).toBeUndefined()
  })
  it('saves wish + tells seller, never sets deliveryDate', async () => {
    const d = { ...mk(R), closedDays: async () => ['2026-12-25'] }
    const r = await handleTrackReply(req({ act: 'delivery', date: '2026-12-24', time: '14:00' }), d, '7.7.10.4')
    expect(r.body).toMatchObject({ ok: true, when: '24/12/2026 14:00' })
    expect(d.patchBooking).toHaveBeenCalledWith('b1', { deliveryWish: { date: '2026-12-24', time: '14:00', at: expect.any(String) } })
    expect(d.notifySeller.mock.calls[0][1]).toContain('เลือกวันรับรถ')
    expect((await handleTrackReply(req({ act: 'delivery', date: '2026-12-25', time: '14:00' }), d, '7.7.10.5')).status).toBe(400)
    expect((await handleTrackReply(req({ act: 'delivery', date: '2026-12-24', time: '14:00' }), mk(B), '7.7.10.6')).status).toBe(400)
  })
})

describe('delivery time for calendar (v1.0.2574)', () => {
  it('passes valid HH:MM only before delivery', () => {
    expect(publicBooking({ ...B, deliveryDate: '2026-12-28', deliveryTime: '14:00' }).deliveryAt).toBe('14:00')
    expect(publicBooking({ ...B, deliveryDate: '2026-12-28', deliveryTime: 'บ่าย' }).deliveryAt).toBeUndefined()
    expect(publicBooking({ ...B, status: 'ส่งมอบแล้ว', deliveryDate: '2026-12-28', deliveryTime: '14:00' }).deliveryAt).toBeUndefined()
  })
})

describe('quick reply for seller (v1.0.2586)', () => {
  it('delivery wish push offers one-tap confirm', async () => {
    const d = mk({ ...B, status: 'รอส่งมอบ', deliveryDate: '' })
    await handleTrackReply(new Request('https://w/track/reply', { method: 'POST', body: JSON.stringify({ t: T, act: 'delivery', date: '2026-12-24', time: '14:00' }) }), d, '7.7.11.1')
    expect(d.notifySeller.mock.calls[0][2]).toEqual([{ label: '✅ ตกลงวันนี้', text: 'ตกลงวันรับรถ วิภา' }])
  })
})

describe('track page question (v1.0.2605)', () => {
  const post = (d, body, ip) => handleTrackReply(new Request('https://w/track/reply', { method: 'POST', body: JSON.stringify({ t: T, ...body }) }), d, ip)
  it('sends question to seller with called button; dedupes', async () => {
    const d = mk()
    expect((await post(d, { act: 'ask', text: 'รถจะมาเมื่อไหร่' }, '6.6.6.1')).body.ok).toBe(true)
    expect(d.patchBooking.mock.calls[0][1].trackAsk.text).toBe('รถจะมาเมื่อไหร่')
    expect(d.notifySeller.mock.calls[0][1]).toContain('💬 "รถจะมาเมื่อไหร่"')
    expect(d.notifySeller.mock.calls[0][2][0].text).toBe('โทรแล้ว วิภา')
    const d2 = mk({ ...B, trackAsk: { text: 'รถจะมาเมื่อไหร่', at: new Date(Date.parse('2026-12-21T02:30:00Z')).toISOString() } })
    await post(d2, { act: 'ask', text: 'รถจะมาเมื่อไหร่' }, '6.6.6.2'); expect(d2.notifySeller).not.toHaveBeenCalled()
    expect((await post(mk(), { act: 'ask', text: '' }, '6.6.6.3')).status).toBe(400)
  })
})

import { trackEta } from '../src/utils/bookingShare.js'
describe('track page ETA (v1.0.2610)', () => {
  it('texts', () => {
    expect(trackEta({ kind: 'ready' }).ready).toBe(true)
    expect(trackEta({ kind: 'transit', date: '2027-01-05' }, '2026-12-21').text).toContain('05/01/2570')
    expect(trackEta({ kind: 'order', date: '2026-12-01' }, '2026-12-21')).toBe(null)
    expect(trackEta({ kind: 'none' })).toBe(null)
  })
  it('view adds eta for waiting booking only', async () => {
    const d = { ...mk(), etaFor: async () => ({ kind: 'transit', date: '2099-01-05', ref: 'VIN123' }), today: '2026-12-21' }
    const r = await handleTrackView(new URL('https://w/track/view?p=1&t=' + T), d, '5.5.5.1')
    expect(r.body.b.eta.text).toContain('05/01/2642'); expect(JSON.stringify(r.body)).not.toContain('VIN123')
    const r2 = await handleTrackView(new URL('https://w/track/view?p=1&t=' + T), { ...d, findBooking: async () => ({ ...B, vin: 'X1' }) }, '5.5.5.2')
    expect(r2.body.b.eta).toBeUndefined()
  })
})

import { mapLink } from './quoteShare.js'
describe('map link (v1.0.2612)', () => {
  it('needs an address', () => {
    expect(mapLink({ name: 'โชว์รูม', address: '99/1 ถ.บางบัวทอง นนทบุรี' })).toBe('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('โชว์รูม 99/1 ถ.บางบัวทอง นนทบุรี'))
    expect(mapLink({ name: 'x', address: '' })).toBe('')
  })
  it('track view includes map', async () => {
    const d = { ...mk(), shop: async () => ({ name: 'โชว์รูม', phone: '021234567', address: '99/1 ถ.บางบัวทอง นนทบุรี' }) }
    const r = await handleTrackView(new URL('https://w/track/view?p=1&t=' + T), d, '5.5.6.1')
    expect(r.body.map).toContain('google.com/maps')
  })
})
