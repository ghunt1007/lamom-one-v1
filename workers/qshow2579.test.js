// (v1.0.2579) LINE "ส่งใบเสนอ วิภา" แนบลิงก์ใบเสนอที่มีอยู่
import { describe, it, expect, vi, afterEach } from 'vitest'
import { lineQuoteResult } from './daily-report.js'

const T = 'ABCDEFGHJKLMNPQRSTUVWX'
const run = async row => {
  const fs = v => typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) }
  vi.stubGlobal('fetch', vi.fn(async url => String(url).includes(':runQuery') ? new Response(JSON.stringify([{ document: { name: 'x/quotations/q1', fields: Object.fromEntries(Object.entries(row).map(([k, v]) => [k, fs(v)])) } }])) : new Response('{}')))
  return lineQuoteResult({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { act: 'show', q: 'วิภา' }, '')
}
describe('show quote with link', () => {
  afterEach(() => vi.unstubAllGlobals())
  const base = { customerName: 'วิภา สุขใจ', vehicleLabel: 'DEEPAL S07', status: 'sent', salesperson: 'สมศรี', createdDate: '2026-12-18', finalPrice: 1149000, basePrice: 1199000 }
  it('appends existing link to customer text', async () => {
    const t = await run({ ...base, shareToken: T })
    expect(t.split('\n\u2063\n').pop()).toContain('quote.html?t=' + T)
  })
  it('no link → hint command', async () => {
    const t = await run(base)
    expect(t).toContain('พิมพ์: ลิงก์ใบเสนอ วิภา สุขใจ'); expect(t).not.toContain('quote.html')
  })
})
