// (v1.0.2546) LINE "ลิงก์ใบเสนอ <ชื่อ>" / "ใครเปิดใบเสนอบ้าง"
import { describe, it, expect, vi, afterEach } from 'vitest'
import { parseLineCommand, lineQuoteLink, lineQuoteViews } from './daily-report.js'

const fsDoc = (id, o) => ({ document: { name: `projects/p/databases/(default)/documents/quotations/${id}`, fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([a, b]) => [a, { stringValue: b }])) } } : { stringValue: v }])) } })
const ago = h => new Date(Date.now() - h * 3600000).toISOString()
function stub(rows) {
  const calls = []
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    calls.push({ url: String(url), init })
    if (String(url).endsWith(':runQuery')) return new Response(JSON.stringify(rows), { status: 200 })
    return new Response('{}', { status: 200 })
  }))
  return calls
}
const env = { FIREBASE_PROJECT_ID: 'p' }
afterEach(() => vi.unstubAllGlobals())

describe('LINE quote link commands (v1.0.2546)', () => {
  it('parses', () => {
    expect(parseLineCommand('ลิงก์ใบเสนอ วิภา')).toMatchObject({ type: 'quotelink', q: 'วิภา' })
    expect(parseLineCommand('ส่งลิงค์ใบเสนอราคา 0812345678')).toMatchObject({ type: 'quotelink', q: '0812345678' })
    expect(parseLineCommand('ใครเปิดใบเสนอบ้าง')).toMatchObject({ type: 'quoteviews' })
    expect(parseLineCommand('ลูกค้าเปิดดูใบเสนอราคาไหม')).toMatchObject({ type: 'quoteviews' })
    expect(parseLineCommand('ใครกดอยากจอง')).toMatchObject({ type: 'quoteviews' })
  })
  it('creates a token when missing and returns message box', async () => {
    const calls = stub([fsDoc('q1', { customerName: 'วิภา สุขใจ', vehicleLabel: 'DEEPAL S07', salesperson: 'สมศรี', status: 'sent', createdDate: '2026-12-20' })])
    const r = await lineQuoteLink(env, 't', { q: 'วิภา' }, 'สมศรี')
    expect(r).toContain('🔗 ลิงก์ใบเสนอราคา วิภา สุขใจ · DEEPAL S07')
    expect(r).toContain('ลูกค้ายังไม่เคยเปิดลิงก์')
    expect(r).toMatch(/quote\.html\?t=[A-Za-z0-9]{22}/)
    expect(calls.some(c => c.init.method === 'PATCH' && c.url.includes('/quotations/q1?updateMask.fieldPaths=shareToken'))).toBe(true)
  })
  it('reuses token, shows views; other sellers cannot see', async () => {
    const calls = stub([fsDoc('q1', { customerName: 'วิภา สุขใจ', salesperson: 'สมศรี', status: 'sent', createdDate: '2026-12-20', shareToken: 'ABCDEFGHJKLMNPQRSTUVWX', shareViews: 2, shareLastViewAt: ago(1) })])
    const r = await lineQuoteLink(env, 't', { q: 'วิภา' }, '')
    expect(r).toContain('quote.html?t=ABCDEFGHJKLMNPQRSTUVWX'); expect(r).toContain('👀 ลูกค้าเปิดดู 2 ครั้ง')
    expect(calls.some(c => c.init.method === 'PATCH')).toBe(false)
    expect(await lineQuoteLink(env, 't', { q: 'วิภา' }, 'มานะ')).toContain('🔍 ไม่พบใบเสนอราคา')
  })
  it('lists who opened', async () => {
    stub([fsDoc('q1', { customerName: 'วิภา สุขใจ', vehicleLabel: 'S07', salesperson: 'สมศรี', phone: '0812345678', status: 'sent', shareViews: 1, shareLastViewAt: ago(50), shareReply: { act: 'book', at: ago(50) } }), fsDoc('q2', { customerName: 'เก่า', salesperson: 'สมศรี', status: 'sent', shareViews: 1, shareLastViewAt: ago(200) })])
    const r = await lineQuoteViews(env, 't', '')
    expect(r).toContain('ยังไม่จอง 1 ราย'); expect(r).toContain('1. วิภา สุขใจ (S07) · กด "อยากจอง" · 👤 สมศรี · 📞 0812345678')
    stub([])
    expect(await lineQuoteViews(env, 't', 'สมศรี')).toContain('ลิงก์ใบเสนอ <ชื่อ>')
  })
})

import { buildWeeklyReport } from './daily-report.js'
describe('Monday weekly report quote-link line (v1.0.2550)', () => {
  it('appears when links were sent', () => {
    const t = buildWeeklyReport({ bookings: [], customers: [], weekQuotes: [{ shareAt: new Date(Date.now() - 864e5).toISOString(), shareViews: 1 }] }, { today: '2026-12-21' })
    expect(t).toContain('🔗 ลิงก์ใบเสนอ 7 วัน: ส่ง 1 ใบ · ลูกค้าเปิดดู 1 (100%)')
    expect(buildWeeklyReport({ bookings: [], customers: [] }, { today: '2026-12-21' })).not.toContain('🔗 ลิงก์ใบเสนอ')
  })
})
