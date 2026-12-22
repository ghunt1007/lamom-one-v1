import { describe, it, expect, vi, afterEach } from 'vitest'
import { lineCreateQuote } from './daily-report.js'
import { VEHICLES as CATALOG } from '../src/data/vehicleList.js'

const toFs = v => v === null ? { nullValue: null } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === 'boolean' ? { booleanValue: v }
  : Array.isArray(v) ? { arrayValue: { values: v.map(toFs) } } : typeof v === 'object' ? { mapValue: { fields: F(v) } } : { stringValue: String(v) }
const F = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, toFs(v)]))
const un = x => x == null ? undefined : 'integerValue' in x ? +x.integerValue : 'doubleValue' in x ? x.doubleValue : 'stringValue' in x ? x.stringValue : 'arrayValue' in x ? (x.arrayValue.values || []).map(un) : 'mapValue' in x ? Object.fromEntries(Object.entries(x.mapValue.fields).map(([k, v]) => [k, un(v)])) : 'booleanValue' in x ? x.booleanValue : null
let posted
function mock(data) {
  posted = null
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const u = String(url), body = typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
    const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.endsWith(':runQuery')) { const q = body.structuredQuery, col = q.from[0].collectionId, mask = q.select?.fields?.map(f => f.fieldPath)
      return ok((data[col] || []).map(({ id, ...r }) => ({ document: { name: `projects/p/databases/(default)/documents/${col}/${id}`, fields: F(mask ? Object.fromEntries(Object.entries(r).filter(([k]) => mask.includes(k))) : r) } }))) }
    if (opt.method === 'POST' && u.includes('/quotations?')) { posted = Object.fromEntries(Object.entries(body.fields).map(([k, v]) => [k, un(v)])); return ok({}) }
    return ok({})
  }))
}
afterEach(() => vi.unstubAllGlobals())
const day = n => new Date(Date.now() + 7 * 3600e3 + n * 864e5).toISOString().slice(0, 10)
const model = [...new Set(CATALOG.map(v => v.model))].find(m => CATALOG.filter(v => v.model === m && v.variant).length > 1)
const cars = CATALOG.filter(v => v.model === model).sort((a, b) => a.price - b.price)
const dear = cars[cars.length - 1]
const old = { id: 'q1', customerId: 'c1', customerName: 'วิภา ทดสอบ', phone: '0811111111', status: 'sent', brand: dear.brand, model, variant: dear.variant, createdDate: day(-5), regFee: 3500, downPayment: 300000, term: 72, rate: 1.85, discount: 10000, tradeIn: 100000, accessories: [{ id: 'f', name: 'ฟิล์ม', price: 8000 }, { id: 'g', name: 'พรม', price: 2000, free: true }] }
const cust = [{ id: 'c1', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0811111111' }]
const run = cmd => lineCreateQuote({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { words: `วิภา ${model}`, discount: null, downPct: null, months: null, ...cmd }, '')

describe('LINE ออกใบเสนอ keeps the terms of the earlier quote (v1.0.2831)', () => {
  it('only the typed discount changes', async () => {
    mock({ customers: cust, quotations: [old] })
    const r = await run({ discount: 20000 })
    const fp = dear.price + 3500 + 8000 - 20000 - 100000
    expect(posted).toMatchObject({ variant: dear.variant, downPayment: 300000, term: 72, rate: 1.85, discount: 20000, tradeIn: 100000, regFee: 3500, finalPrice: fp, monthlyPayment: Math.round((fp - 300000) * (1 + 0.0185 * 6) / 72) })
    expect(posted.accessories).toHaveLength(2)
    expect(r).toContain('📄 ใช้ตามใบเดิม')
    expect(r).toContain('ฟิล์ม')
  })
  it('typed terms win', async () => {
    mock({ customers: cust, quotations: [old] })
    await run({ downPct: 20, months: 48 })
    expect(posted.term).toBe(48)
    expect(posted.downPayment).toBe(Math.round(posted.finalPrice * 0.2 / 1000) * 1000)
    expect(posted.discount).toBe(10000)
  })
  it('cash typed, or an old cash quote, stays cash', async () => {
    mock({ customers: cust, quotations: [old] })
    await run({ cash: true })
    expect(posted).toMatchObject({ payType: 'cash', downPayment: 0, monthlyPayment: 0, tradeIn: 100000 })
    mock({ customers: cust, quotations: [{ ...old, payType: 'cash', downPayment: 0, term: 0, rate: null }] })
    expect(await run({})).toContain('💵 ชำระเงินสด')
    expect(posted.payType).toBe('cash')
  })
  it('an old, rejected or expired-campaign quote is not reused for its discount or rate', async () => {
    for (const o of [{ createdDate: day(-90) }, { status: 'rejected' }, { bookingId: 'b' }]) { mock({ customers: cust, quotations: [{ ...old, ...o }] }); expect(await run({})).not.toContain('ใบเดิม '); expect(posted.term).toBe(60) }
    mock({ customers: cust, quotations: [{ ...old, promoUntil: day(-1) }] })
    await run({})
    expect(posted.discount).toBe(0)
    expect(posted.rate).not.toBe(1.85)
    expect(posted.downPayment).toBe(300000)
  })
})
