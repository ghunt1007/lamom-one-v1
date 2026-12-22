import { describe, it, expect, vi } from 'vitest'
import { handleQuoteView, handleQuoteReply } from './quoteShare.js'

const T = 'ABCDEFGHJKLMNPQRSTUVWX'
const Q = { id: 'q1', shareToken: T, customerName: 'คุณวิภา ทดสอบ', phone: '0812345678', vehicleLabel: 'DEEPAL S07', basePrice: 1199000, finalPrice: 1199000, salesperson: 'สมชาย', status: 'sent' }
const mk = (q = Q, extra = {}) => ({ findByToken: vi.fn(async t => (t === T ? q : null)), patch: vi.fn(async () => true), shop: async () => ({ name: 'โชว์รูม', phone: '021234567' }), notifySeller: vi.fn(async () => true), notifyApp: vi.fn(async () => true), now: Date.parse('2026-12-21T03:00:00Z'), today: '2026-12-21', ...extra })
const u = s => new URL('https://w.dev/quote/view' + s)

describe('worker /quote/view + /quote/reply (v1.0.2544)', () => {
  it('shows the quote, counts the view and tells the seller', async () => {
    const d = mk()
    const r = await handleQuoteView(u('?t=' + T), d, '1.1.1.1')
    expect(r.status).toBe(200); expect(r.body.q.car).toContain('S07'); expect(JSON.stringify(r.body)).not.toContain('0812345678')
    expect(d.patch).toHaveBeenCalledWith('q1', expect.objectContaining({ shareViews: 1, shareFirstViewAt: expect.any(String), shareNotifiedAt: expect.any(String) }))
    expect(d.notifySeller).toHaveBeenCalledWith('สมชาย', expect.stringContaining('เปิดดูใบเสนอราคา'))
    expect(d.notifyApp).toHaveBeenCalledWith('สมชาย', '👀 คุณวิภา ทดสอบ เปิดดูใบเสนอราคาแล้ว', expect.any(String), 'q1')
  })
  it('does not re-notify within 3 hours and preview does not count', async () => {
    const d = mk({ ...Q, shareViews: 1, shareFirstViewAt: '2026-12-21T02:00:00Z', shareNotifiedAt: '2026-12-21T02:00:00Z' })
    await handleQuoteView(u('?t=' + T), d, '1.1.1.2')
    expect(d.patch.mock.calls[0][1]).toEqual({ shareViews: 2, shareLastViewAt: expect.any(String) })
    expect(d.notifySeller).not.toHaveBeenCalled()
    const p = mk()
    expect((await handleQuoteView(u('?t=' + T + '&p=1'), p, '1.1.1.3')).status).toBe(200)
    expect(p.patch).not.toHaveBeenCalled(); expect(p.notifySeller).not.toHaveBeenCalled()
  })
  it('rejects bad / unknown / cancelled links', async () => {
    expect((await handleQuoteView(u('?t=x'), mk(), '1.1.1.4')).status).toBe(404)
    expect((await handleQuoteView(u('?t=ZZZZZZZZZZZZZZZZZZZZZZ'), mk(), '1.1.1.4')).status).toBe(404)
    const c = await handleQuoteView(u('?t=' + T), mk({ ...Q, status: 'cancelled' }), '1.1.1.4')
    expect(c.status).toBe(410); expect(c.body.tel).toBe('021234567')
  })
  it('customer reply notifies seller once per hour per button', async () => {
    const req = b => new Request('https://w.dev/quote/reply', { method: 'POST', body: JSON.stringify(b) })
    const d = mk()
    const r = await handleQuoteReply(req({ t: T, act: 'book' }), d, '2.2.2.1')
    expect(r.status).toBe(200)
    expect(d.patch).toHaveBeenCalledWith('q1', { shareReply: { act: 'book', at: expect.any(String) } })
    expect(d.notifySeller).toHaveBeenCalledWith('สมชาย', expect.stringContaining('อยากจอง'), expect.any(Array))
    expect(d.notifyApp).toHaveBeenCalledWith('สมชาย', '🙋 คุณวิภา ทดสอบ กด "อยากจอง" ในใบเสนอราคา', expect.any(String), 'q1')
    const d2 = mk({ ...Q, shareReply: { act: 'book', at: '2026-12-21T02:30:00Z' } })
    expect((await handleQuoteReply(req({ t: T, act: 'book' }), d2, '2.2.2.2')).status).toBe(200)
    expect(d2.notifySeller).not.toHaveBeenCalled()
    expect((await handleQuoteReply(req({ t: T, act: 'drop table' }), mk(), '2.2.2.3')).status).toBe(400)
  })
})

describe('LINE invite on quote page (v1.0.2559)', () => {
  it('asks invite for the quote customer only, not on preview', async () => {
    const lineInvite = vi.fn(async (col, c) => (c && !c.lineUserId ? 'https://line.me/R/oaMessage/@abc/?x' : ''))
    const d = mk({ ...Q, customerId: 'c9' }, { lineInvite, getCustomer: async id => ({ id }) })
    const r = await handleQuoteView(new URL('https://w/quote/view?t=' + T), d, '9.9.1.1')
    expect(r.body.line).toContain('line.me'); expect(lineInvite).toHaveBeenCalledWith('customers', { id: 'c9' })
    const p = await handleQuoteView(new URL('https://w/quote/view?p=1&t=' + T), d, '9.9.1.2')
    expect(p.body.line).toBeUndefined()
    const linked = mk({ ...Q, customerId: 'c9' }, { lineInvite, getCustomer: async id => ({ id, lineUserId: 'U1' }) })
    expect((await handleQuoteView(new URL('https://w/quote/view?t=' + T), linked, '9.9.1.3')).body.line).toBeUndefined()
    expect((await handleQuoteView(new URL('https://w/quote/view?t=' + T), mk(Q, { lineInvite, getCustomer: async () => null }), '9.9.1.4')).body.line).toBeUndefined()
  })
})

describe('follow-up text box in seller LINE (v1.0.2561)', () => {
  it('first view push carries a copyable customer message box', async () => {
    const d = mk({ ...Q, promoUntil: '2026-12-31' })
    await handleQuoteView(new URL('https://w/quote/view?t=' + T), d, '9.9.2.1')
    const text = d.notifySeller.mock.calls[0][1]
    const boxes = text.split('\n\u2063\n')
    expect(boxes).toHaveLength(3)
    expect(boxes[2]).toContain('คุณวิภาค่ะ/ครับ'); expect(boxes[2]).toContain('31/12/2569')
    expect(boxes[2]).not.toContain('0812345678')
  })
  it('reply push uses the button the customer pressed', async () => {
    const d = mk()
    await handleQuoteReply(new Request('https://w/quote/reply', { method: 'POST', body: JSON.stringify({ t: T, act: 'call' }) }), d, '9.9.2.2')
    expect(d.notifySeller.mock.calls[0][1].split('\n\u2063\n')[2]).toContain('ได้รับเรื่องให้โทรกลับ')
  })
})

describe('compare on quote page (v1.0.2562)', () => {
  it('adds compare list when same customer has other open quotes', async () => {
    const d = mk({ ...Q, customerId: 'c1', createdDate: '2026-12-20' }, { customerQuotes: async () => [{ id: 'q2', customerId: 'c1', vehicleLabel: 'DEEPAL S05', finalPrice: 899000, createdDate: '2026-12-19' }] })
    const r = await handleQuoteView(new URL('https://w/quote/view?t=' + T), d, '9.9.3.1')
    expect(r.body.compare).toEqual([expect.objectContaining({ car: 'DEEPAL S05', total: 899000 })])
    const none = await handleQuoteView(new URL('https://w/quote/view?t=' + T), mk(Q, { customerQuotes: async () => { throw new Error('x') } }), '9.9.3.2')
    expect(none.status).toBe(200); expect(none.body.compare).toBeUndefined()
  })
})

describe('renew request on expired quote (v1.0.2568)', () => {
  it('seller gets renew note and customer text', async () => {
    const d = mk({ ...Q, validUntil: '2026-12-01' })
    const r = await handleQuoteReply(new Request('https://w/quote/reply', { method: 'POST', body: JSON.stringify({ t: T, act: 'renew' }) }), d, '9.9.4.1')
    expect(r.body).toMatchObject({ ok: true, act: 'renew' })
    const txt = d.notifySeller.mock.calls[0][1]
    expect(txt).toContain('ขอราคาล่าสุด'); expect(txt).toContain('ต่ออายุหรือออกใบใหม่')
    expect(txt.split('\n\u2063\n')[2]).toContain('ส่งใบเสนอใหม่ให้')
  })
})

describe('quote reply quick (v1.0.2586)', () => {
  it('seller gets show-quote quick reply', async () => {
    const d = mk()
    await handleQuoteReply(new Request('https://w/quote/reply', { method: 'POST', body: JSON.stringify({ t: T, act: 'book' }) }), d, '9.9.5.1')
    expect(d.notifySeller.mock.calls[0][2]).toEqual([{ label: '📄 ดูใบเสนอนี้', text: 'ส่งใบเสนอ วิภา ทดสอบ' }, { label: '✅ โทรแล้ว', text: 'โทรแล้ว วิภา' }])
  })
})

describe('quote reply think has no called button (v1.0.2587)', () => {
  it('think → only show-quote', async () => {
    const d = mk()
    await handleQuoteReply(new Request('https://w/quote/reply', { method: 'POST', body: JSON.stringify({ t: T, act: 'think' }) }), d, '9.9.5.7')
    expect(d.notifySeller.mock.calls[0][2]).toEqual([{ label: '📄 ดูใบเสนอนี้', text: 'ส่งใบเสนอ วิภา ทดสอบ' }])
  })
})

describe('customer types a question (v1.0.2604)', () => {
  const post = (d, body, ip) => handleQuoteReply(new Request('https://w/quote/reply', { method: 'POST', body: JSON.stringify({ t: T, ...body }) }), d, ip)
  it('sends the question text to the seller, stored on shareReply', async () => {
    const d = mk()
    const r = await post(d, { act: 'ask', text: 'สีขาว<มี>รถพร้อมส่งไหม' }, '9.9.6.1')
    expect(r.body.ok).toBe(true)
    expect(d.patch.mock.calls[0][1].shareReply).toMatchObject({ act: 'ask', text: 'สีขาว มี รถพร้อมส่งไหม' })
    expect(d.notifySeller.mock.calls[0][1]).toContain('💬 "สีขาว มี รถพร้อมส่งไหม"')
  })
  it('rejects empty question', async () => {
    expect((await post(mk(), { act: 'ask', text: ' ' }, '9.9.6.2')).status).toBe(400)
  })
})

import { quoteViewBadge as __qvb } from '../src/utils/quoteShare.js'
describe('badge shows question (v1.0.2604)', () => {
  it('ask text in badge', () => { expect(__qvb({ shareViews: 2, shareReply: { act: 'ask', text: 'มีสีขาวไหม' } })).toContain('❓ ลูกค้าถาม: "มีสีขาวไหม"') })
})

import { viewedQuotesToChase as __vq, viewedQuoteLine as __vql, isQuoteViewsQuestion as __iqv } from '../src/utils/quoteShare.js'
describe('questions in viewed list (v1.0.2606)', () => {
  it('shows question text and matches phrasing', () => {
    const now = Date.parse('2026-12-21T03:00:00Z')
    const l = __vq([{ id: 'q', customerName: 'วิภา', status: 'sent', shareReply: { act: 'ask', at: '2026-12-21T02:00:00Z', text: 'มีสีขาวไหม' } }], now)
    expect(__vql(l[0])).toContain('❓ ถาม "มีสีขาวไหม"')
    expect(__iqv('ลูกค้าถามอะไรมาบ้าง')).toBe(true); expect(__iqv('ใครถามมาบ้าง')).toBe(true); expect(__iqv('ใครเปิดใบเสนอบ้าง')).toBe(true)
  })
})
