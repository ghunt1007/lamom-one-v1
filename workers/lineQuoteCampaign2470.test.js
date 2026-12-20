import { describe, it, expect, vi, afterEach } from 'vitest'
import { lineCreateQuote } from './daily-report.js'
import { VEHICLES as CATALOG } from '../src/data/vehicleList.js'

const S = v => ({ stringValue: String(v) })
const N = v => ({ integerValue: String(v) })
const doc = (col, id, fields) => ({ document: { name: `projects/p/databases/(default)/documents/${col}/${id}`, fields } })
let posted
function mock(data) {
  posted = null
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const u = String(url), body = opt.body && typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
    const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.endsWith(':runQuery')) { const col = body.structuredQuery.from[0].collectionId; return ok((data[col] || []).map(([id, f]) => doc(col, id, f))) }
    if (opt.method === 'POST' && u.includes('/quotations?')) { posted = body.fields; return ok({}) }
    return ok({})
  }))
}
afterEach(() => vi.unstubAllGlobals())

describe('LINE ออกใบเสนอ uses active campaigns (v1.0.2470)', () => {
  it('applies campaign discount, promoUntil and mentions it', async () => {
    const v = CATALOG.find(x => x.price > 500000)
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    const end = new Date(Date.parse(today) + 5 * 864e5).toISOString().slice(0, 10)
    mock({
      customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0811111111') }]],
      sales_programs: [['p1', { type: S('showroom'), title: S('ลดสิ้นปี'), amount: N(20000), brand: S(v.brand), models: S(v.model), dateFrom: S(today), dateTo: S(end) }]],
    })
    const r = await lineCreateQuote({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { words: `วิภา ${v.model}` }, '')
    expect(r).toContain('🎯 แคมเปญ')
    expect(Number(posted?.discount?.integerValue ?? posted?.discount?.doubleValue)).toBe(20000)
    expect(posted?.promoUntil?.stringValue).toBe(end)
  })
})

describe('LINE ออกใบเสนอ compares with the customer rival quote (v1.0.2523)', () => {
  it('appends rival line + net price gap', async () => {
    const v = CATALOG.find(x => x.price > 500000)
    const now = new Date().toISOString()
    mock({
      customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0811111111') }]],
      ai_documents: [['a1', { category: S('rival_quote'), status: S('saved'), rival: { mapValue: { fields: { dealer: S('โชว์รูม X'), brand: S(v.brand), model: S(v.model), price: N(v.price), discount: N(30000) } } }, savedTo: { mapValue: { fields: { customerId: S('c1') } } }, createdAt: { timestampValue: now } }]],
    })
    const r = await lineCreateQuote({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { words: `วิภา ${v.model}` }, '')
    expect(r).toContain('🥊 โชว์รูม X')
    expect(r).toContain('แพงกว่าร้านอื่น')
    expect(r).toContain('อยู่ 30,000 บาท')
  })
})
