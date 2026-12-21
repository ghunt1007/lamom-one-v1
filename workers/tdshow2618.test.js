// (v1.0.2618) ลิงก์ยืนยันนัดใช้กับนัดเข้าโชว์รูมด้วย
import { describe, it, expect, vi, afterEach } from 'vitest'
import { handleTdView, handleTdReply } from './quoteShare.js'
import { lineTdLink } from './daily-report.js'
import { apptAsTd, publicTd, tdReplyText, tdReplyQuick } from '../src/utils/tdShare.js'
import { pickApptReminders } from './apptRemind.js'

const T = 'ABCDEFGHJKLMNPQRSTUVWX'
const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
const plus = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
const A = { id: 'a1', shareToken: T, custName: 'คุณนภา ดีใจ', phone: '0899999999', date: plus(1), time: '13:00', salesperson: 'วิชัย', purpose: 'ดูรถ', interestedIn: 'AION V', status: 'scheduled' }
const fsDoc = (col, id, f) => ({ document: { name: `p/${col}/${id}`, fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, { stringValue: String(v) }])) } })
afterEach(() => vi.unstubAllGlobals())

describe('showroom appointment link (v1.0.2618)', () => {
  it('normalises appointment fields', () => {
    const t = apptAsTd(A)
    expect(t).toMatchObject({ kind: 'showroom', customerName: 'คุณนภา ดีใจ', staff: 'วิชัย', model: 'AION V' })
    expect(publicTd(t, { today })).toMatchObject({ kind: 'showroom', first: 'นภา', open: true })
    expect(tdReplyText(t, 'confirm')).toMatch(/^🏬 .*นัดเข้าโชว์รูม[\s\S]*ต้อนรับ/)
    expect(tdReplyQuick(t, 'move', { date: plus(2), time: '15:00' })[0].text).toBe(`เลื่อนนัดโชว์รูม นภา ${plus(2).slice(8, 10)}/${plus(2).slice(5, 7)} 15:00`)
  })
  it('reply patches appointments collection and links to showroom page', async () => {
    const d = { findTd: async () => ({ ...apptAsTd(A), _col: 'appointments' }), patchTd: vi.fn(async () => true), notifySeller: vi.fn(async () => true), notifyApp: vi.fn(async () => true), today, now: Date.now() }
    const r = await handleTdReply(new Request('https://w/td/reply', { method: 'POST', body: JSON.stringify({ t: T, act: 'confirm' }) }), d, '9.9.9.1')
    expect(r.body.ok).toBe(true)
    expect(d.patchTd.mock.calls[0][2]).toBe('appointments')
    expect(d.notifySeller.mock.calls[0][0]).toBe('วิชัย')
    expect(d.notifyApp.mock.calls[0][3]).toBe('/crm/showroom')
    const v = await handleTdView(new URL('https://w/td/view?t=' + T), d, '9.9.9.2')
    expect(v.body.d.kind).toBe('showroom'); expect(d.patchTd.mock.calls[1][2]).toBe('appointments')
  })
  it('17:00 reminder for showroom carries the link', () => {
    const cust = { id: 'c9', firstName: 'นภา', phone: '0899999999', lineUserId: 'U' + 'b'.repeat(32) }
    const r = pickApptReminders({ appointments: [{ ...A, date: '2026-12-22', shareToken: '' }], customers: [cust], tomorrow: '2026-12-22', mkToken: () => 'Q'.repeat(22) })
    expect(r.send[0].text).toContain('/td.html?t=' + 'Q'.repeat(22)); expect(r.send[0].extra).toEqual({ shareToken: 'Q'.repeat(22) })
  })
  it('LINE ลิงก์นัดโชว์รูม finds appointments', async () => {
    const f = vi.fn(async url => ({ ok: true, json: async () => String(url).includes('runQuery') ? [] : [] }))
    f.mockImplementation(async (url, init) => {
      const body = String(init?.body || '')
      if (body.includes('"appointments"')) return { ok: true, json: async () => [fsDoc('appointments', 'a1', { ...A, shareToken: '' })] }
      return { ok: true, json: async () => [] }
    })
    vi.stubGlobal('fetch', f)
    const t = await lineTdLink({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { q: 'นภา', kind: 'showroom' }, 'วิชัย')
    expect(t).toContain('🏬 นัดเข้าโชว์รูม'); expect(t).toMatch(/\u2063\n[\s\S]*(?:ยืนยัน|เตือน)นัดเข้าโชว์รูม/); expect(t).toMatch(/td\.html\?t=[A-Za-z0-9]{22}/)
    expect(f.mock.calls.some(c => String(c[0]).includes('/appointments/a1?updateMask.fieldPaths=shareToken'))).toBe(true)
  })
})

import { apptTomorrowLine } from './daily-report.js'
describe('18:00 tomorrow appointments line (v1.0.2619)', () => {
  it('counts confirmed / move-or-call / no link', () => {
    const tmr = '2026-12-22'
    const tds = [{ date: tmr, status: 'scheduled', shareToken: T, custConfirmedAt: 'x' }, { date: tmr, status: 'scheduled' }, { date: tmr, status: 'cancelled' }, { date: '2026-12-23', status: 'scheduled' }]
    const aps = [{ date: tmr, status: 'scheduled', shareToken: T, moveWish: { date: '2026-12-24', time: '10:00' } }]
    expect(apptTomorrowLine(tds, aps, '2026-12-21')).toBe('  • 📅 นัดพรุ่งนี้ 3 ราย — ยืนยันแล้ว 1 · ⚠️ ขอเลื่อน/ให้โทร 1 · ยังไม่ได้ส่งลิงก์ยืนยัน 1')
    expect(apptTomorrowLine([], [], '2026-12-21')).toBe(null)
  })
})

import { buildMorningSections } from './daily-report.js'
describe('09:00 seller: today test drives show link reply (v1.0.2621)', () => {
  it('shows confirmation and hints the link command when not sent', () => {
    const today = '2026-12-21'
    const testDrives = [
      { id: 't1', customerName: 'วิภา สุขใจ', staff: 'สมศรี', date: today, time: '10:00', status: 'scheduled', shareToken: T, custConfirmedAt: 'x' },
      { id: 't2', customerName: 'คุณมานะ ดี', staff: 'สมศรี', date: today, time: '14:00', status: 'scheduled' },
    ]
    const secs = buildMorningSections({ bookings: [], customers: [], followups: [], testDrives, programs: [], events: [], appointments: [], quotes: [], rivalDocs: [] }, { today })
    const t = secs.map(s => s.text).join('\n')
    expect(t).toContain('วิภา สุขใจ · ยังไม่มีใบเสนอ · ✅ ยืนยันในลิงก์แล้ว')
    expect(t).toContain('ลิงก์นัดทดลองขับ มานะ')
  })
})

describe('td page links to the open quote (v1.0.2622)', () => {
  it('newest open shared quote only', async () => {
    const Q = 'QWERTYUPASDFGHJKZXCVBN'
    const d = { findTd: async () => ({ ...apptAsTd({ ...A, customerId: 'c9' }), _col: 'appointments' }), patchTd: vi.fn(async () => true), today, customerQuotes: vi.fn(async () => [{ status: 'sent', shareToken: 'OLDxxxxxxxxxxxxxxxxxxx', createdDate: '2026-12-01' }, { status: 'sent', shareToken: Q, createdDate: '2026-12-20' }, { status: 'cancelled', shareToken: 'CANxxxxxxxxxxxxxxxxxxx', createdDate: '2026-12-21' }]) }
    const v = await handleTdView(new URL('https://w/td/view?t=' + T + '&p=1'), d, '9.9.9.5')
    expect(v.body.quote).toBe('https://lamom-one.pages.dev/quote.html?t=' + Q)
    expect(d.customerQuotes.mock.calls[0][0]).toEqual({ customerId: 'c9', phone: '' })
    const v2 = await handleTdView(new URL('https://w/td/view?t=' + T + '&p=1'), { ...d, customerQuotes: async () => [] }, '9.9.9.6')
    expect(v2.body.quote).toBeUndefined()
  })
})

import { tdCanAskQuote } from '../src/utils/tdShare.js'
describe('after the visit: ask for a quote (v1.0.2623)', () => {
  it('done within 14 days can ask; seller gets 📄 ออกใบเสนอ button', async () => {
    const td0 = { id: 't5', shareToken: T, customerName: 'คุณวิภา สุขใจ', phone: '0812345678', model: 'DEEPAL S07', staff: 'สมศรี', date: plus(-2), time: '10:00', status: 'done', _col: 'test_drives' }
    expect(tdCanAskQuote(td0, today)).toBe(true)
    expect(tdCanAskQuote({ ...td0, date: plus(-20) }, today)).toBe(false)
    expect(tdCanAskQuote({ ...td0, status: 'scheduled' }, today)).toBe(false)
    expect(publicTd(td0, { today })).toMatchObject({ askQuote: true, done: true, open: false })
    const d = { findTd: async () => td0, patchTd: vi.fn(async () => true), notifySeller: vi.fn(async () => true), notifyApp: vi.fn(async () => true), today, now: Date.now() }
    const r = await handleTdReply(new Request('https://w/td/reply', { method: 'POST', body: JSON.stringify({ t: T, act: 'quote' }) }), d, '9.9.8.1')
    expect(r.body.ok).toBe(true)
    expect(d.patchTd.mock.calls[0][1].quoteAskAt).toBeTruthy()
    expect(d.notifySeller.mock.calls[0][2][0]).toEqual({ label: '📄 ออกใบเสนอ', text: 'ออกใบเสนอ วิภา DEEPAL S07' })
    const c = await handleTdReply(new Request('https://w/td/reply', { method: 'POST', body: JSON.stringify({ t: T, act: 'call' }) }), d, '9.9.8.2')
    expect(c.body.ok).toBe(true)
    const bad = await handleTdReply(new Request('https://w/td/reply', { method: 'POST', body: JSON.stringify({ t: T, act: 'confirm' }) }), d, '9.9.8.3')
    expect(bad.status).toBe(400)
    const no = await handleTdReply(new Request('https://w/td/reply', { method: 'POST', body: JSON.stringify({ t: T, act: 'quote' }) }), { ...d, findTd: async () => ({ ...td0, status: 'scheduled', date: plus(1) }) }, '9.9.8.4')
    expect(no.status).toBe(400)
  })
})

import { quoteAskNeed } from '../src/utils/tdShare.js'
import { hasRecentQuote } from '../src/utils/quoteQuestions.js'
describe('quote asks waiting for a quote (v1.0.2624)', () => {
  it('drops ones with a quote made after the ask', () => {
    const rows = [{ customerName: 'วิภา', customerId: 'c1', quoteAskAt: plus(-1) + 'T03:00:00Z' }, { customerName: 'มานะ', customerId: 'c2', quoteAskAt: plus(-2) + 'T03:00:00Z' }, { customerName: 'เก่า', quoteAskAt: plus(-30) + 'T03:00:00Z' }]
    const quotes = [{ customerId: 'c2', createdDate: plus(-1), status: 'draft' }, { customerId: 'c1', createdDate: plus(-5), status: 'sent' }]
    expect(quoteAskNeed(rows, quotes, today, hasRecentQuote).map(r => r.customerName)).toEqual(['วิภา'])
  })
})

describe('09:00 seller: quote asked on appointment link (v1.0.2625)', () => {
  it('lists and focuses', () => {
    const td = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    const testDrives = [{ id: 't1', customerName: 'วิภา สุขใจ', staff: 'สมศรี', date: td, status: 'done', quoteAskAt: td + 'T03:00:00Z', model: 'S07', phone: '0812345678' }]
    const secs = buildMorningSections({ bookings: [], customers: [], followups: [], testDrives, programs: [], events: [], appointments: [], quotes: [], rivalDocs: [] }, { today: td })
    const t = secs.map(s => s.text).join('\n')
    expect(t).toContain('📄 ลูกค้ากดขอใบเสนอราคาในลิงก์นัด: 1 ราย')
    expect(t).toContain('วิภา สุขใจ (S07) · 📞 0812345678')
    expect(JSON.stringify(secs.map(s => s.focus))).toContain('ส่งใบเสนอให้ วิภา สุขใจ')
  })
})
