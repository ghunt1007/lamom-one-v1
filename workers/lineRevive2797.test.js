// (v1.0.2797) ออกใบเสนอให้ลูกค้าที่เคยเสียดีลทาง LINE → เอากลับเข้ารายชื่อ
import { describe, it, expect, vi, afterEach } from 'vitest'
import { lineCreateQuote, lineQuoteResult } from './daily-report.js'
import { VEHICLES as CATALOG } from '../src/data/vehicleList.js'
import { unlostPatch } from '../src/utils/reviveCustomer.js'
const S = v => ({ stringValue: String(v) })
let patched
function mock(cust) {
  patched = []
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const u = String(url), body = typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
    const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.endsWith(':runQuery')) { const col = body.structuredQuery.from[0].collectionId; return ok(col === 'customers' ? [{ document: { name: 'projects/p/databases/(default)/documents/customers/c1', fields: cust } }] : []) }
    if (opt.method === 'PATCH' && u.includes('/customers/c1')) patched.push(body.fields)
    return ok({})
  }))
}
afterEach(() => vi.unstubAllGlobals())
const base = { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0811111111') }
const v = CATALOG.find(x => x.price > 500000)
describe('revive a lost customer', () => {
  it('LINE quote clears isLost, keeps the old reason and says so', async () => {
    mock({ ...base, isLost: { booleanValue: true }, lostReason: S('ราคา') })
    const r = await lineCreateQuote({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { words: `วิภา ${v.model}` }, '')
    expect(r).toContain('เอากลับเข้ารายชื่อ')
    expect(patched).toHaveLength(1)
    expect(patched[0].isLost).toEqual({ booleanValue: false })
    expect(patched[0].prevLostReason).toEqual(S('ราคา'))
  })
  it('leaves an active customer alone', async () => {
    mock(base)
    const r = await lineCreateQuote({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { words: `วิภา ${v.model}` }, '')
    expect(r).not.toContain('เสียดีล')
    expect(patched).toHaveLength(0)
    expect(unlostPatch({})).toEqual({})
  })
})
describe('LINE "ใบเสนอ … ส่งแล้ว" closes the follow-up of the replaced quote', () => {
  it('only the old quote of the same car', async () => {
    const qt = (id, x) => ({ document: { name: `projects/p/databases/(default)/documents/quotations/${id}`, fields: { customerId: S('c1'), customerName: S('วิภา ทดสอบ'), phone: S('0811111111'), createdDate: S('2026-12-01'), ...x } } })
    const fu = (id, q) => ({ document: { name: `projects/p/databases/(default)/documents/followups/${id}`, fields: { status: S('pending'), sourceQuotationId: S(q) } } })
    const data = { quotations: [qt('new', { status: S('draft'), model: S('S07'), createdDate: S('2026-12-22') }), qt('old', { status: S('sent'), model: S('S07') }), qt('oth', { status: S('sent'), model: S('S05') })], followups: [fu('f1', 'old'), fu('f2', 'oth')] }
    const done = []
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
      const u = String(url), ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
      if (u.endsWith(':runQuery')) return ok(data[JSON.parse(opt.body).structuredQuery.from[0].collectionId] || [])
      if (opt.method === 'PATCH' && u.includes('/followups/')) done.push(u.match(/followups\/(\w+)/)[1])
      return ok({})
    }))
    expect(await lineQuoteResult({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { act: 'sent', q: 'วิภา' }, '')).toContain('บันทึกว่าส่งใบเสนอราคาแล้ว')
    expect(done).toEqual(['f1'])
  })
})
