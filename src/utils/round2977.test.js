// (v1.0.2977) เอกสารไม่มีชื่อลูกค้า: มีเบอร์ → หาเจ้าของให้ · ไม่มีอะไรเลย → เก็บที่อ่านได้ไว้ลงตอนบอกเจ้าของ
import { describe, it, expect, vi, afterEach } from 'vitest'
import { lineDocCommand, parseDocCmd } from '../../workers/lineDoc.js'
import { parseDocReply, namedByPhone, docPending, resultFromHistory } from './docReader.js'

const read = customer => parseDocReply(JSON.stringify({ category: 'customer_doc', title: 'สลิป', summary: 's', keyPoints: [], customer }))
const cs = [{ id: 'a', firstName: 'มานะ', lastName: 'ใจดี', phone: '081-111-1111' }, { id: 'b', firstName: 'วิภา', phone: '0822222222' }, { id: 'c', firstName: 'ซ้ำ', phone: '0822222222' }, { id: 'd', firstName: 'ลบ', phone: '0833333333', deleted: true }]
describe('v1.0.2977 เอกสารไม่มีชื่อ', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('LINE: สลิปเงินเดือนไม่มีชื่อ → บอกว่าเป็นของใคร → รายได้ลงข้อมูลลูกค้า', async () => {
    const dec = v => 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : 'integerValue' in v ? Number(v.integerValue) : 'nullValue' in v ? null : Object.values(v)[0]
    const w = [], r = read({ name: '', phone: '', docTypes: ['สลิปเงินเดือน'], income: 45000, occupation: 'พนักงานบริษัท' })
    const doc = { id: 'd1', code: 'abcde', status: 'read', category: 'customer_doc', title: 'สลิป', summary: 's', lineUserId: 'U1', savedTo: {}, createdAt: '2026-12-24T00:50:00Z', pending: docPending(r) }
    vi.stubGlobal('fetch', async (u, o = {}) => {
      if (o.body && (o.method === 'POST' || o.method === 'PATCH')) w.push([String(u), dec({ mapValue: { fields: JSON.parse(o.body).fields || {} } })])
      return { ok: true, status: 200, json: async () => ({ name: 'x/y/n1', fields: /customers\/a/.test(u) ? { firstName: { stringValue: 'มานะ' }, lastName: { stringValue: 'ใจดี' }, phone: { stringValue: '0811111111' } } : {} }) }
    })
    const deps = { decode: dec, runQuery: async (_e, _t, c) => c === 'ai_documents' ? [doc] : c === 'customers' ? cs : [], now: '2026-12-24T01:00:00Z', today: '2026-12-24', who: { userId: 'U1', name: 'วิภา', isOwner: true } }
    await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', parseDocCmd('บันทึกเอกสาร abcde ของ มานะ'), deps)
    expect(w.some(([u, f]) => /customers\/a/.test(u) && f.monthlyIncome === 45000), JSON.stringify(w).slice(0, 600)).toBe(true)
  })
  it('เบอร์ตรงคนเดียว = ของคนนั้น พร้อมรายได้ที่อ่านได้', () => {
    const r = read({ name: '', phone: '0811111111', docTypes: ['สลิปเงินเดือน'], income: 45000 })
    expect(r.customer).toBe(null)
    expect(namedByPhone(r, cs).customer).toMatchObject({ name: 'มานะ ใจดี', income: 45000, docTypes: ['สลิปเงินเดือน'] })
  })
  it('เบอร์ซ้ำสองคน / ลูกค้าถูกลบ / ไม่มีในระบบ = ไม่เดา', () => {
    for (const phone of ['0822222222', '0833333333', '0899999999', '']) expect(namedByPhone(read({ name: '', phone, income: 1 }), cs).customer, phone).toBe(null)
  })
  it('มีชื่ออยู่แล้วไม่เปลี่ยน', () => { const r = read({ name: 'นายสมชาย', phone: '0811111111' }); expect(r.byPhone).toBeUndefined(); expect(namedByPhone(r, cs)).toBe(r) })
  it('เก็บไว้รอบอกเจ้าของได้ และเอกสารว่างไม่เก็บอะไร', () => {
    const r = read({ name: '', phone: '', docTypes: ['สลิปเงินเดือน'], income: 45000 })
    expect(resultFromHistory({ category: 'customer_doc', pending: docPending(r) }).byPhone.income).toBe(45000)
    expect(read({ name: '' }).byPhone).toBeUndefined()
    expect(read(null).byPhone).toBeUndefined()
  })
})
