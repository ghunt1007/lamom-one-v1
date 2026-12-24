import { describe, it, expect, vi, afterEach } from 'vitest'
import { bookingFormCheck, deliveryFormCheck, deliveryCheckLines, isLooseDoc, stalePatch, canLinkDoc } from './docReader.js'
import { withdrawFormCheck, withdrawCheckLines } from './withdrawDoc.js'
import { bookingOfOther } from './bookingMatch.js'
import { lineDocCommand, parseDocCmd } from '../../workers/lineDoc.js'

describe('เอกสารที่บันทึกก่อนรู้ว่าเป็นของใคร', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('เก็บผลอ่านไว้เฉพาะเอกสารลูกค้าที่ยังไม่ได้ลงที่ไหน', () => {
    expect(isLooseDoc('payment_slip', { programIds: [], kbId: '', customerId: '' })).toBe(true)
    expect(isLooseDoc('payment_slip', { customerId: 'c1' })).toBe(false)
    expect(isLooseDoc('customer_doc', { taskIds: ['t'] })).toBe(false)
    expect(isLooseDoc('campaign', {})).toBe(false)
    expect(stalePatch({ status: 'saved' })).toEqual({ pending: null })
    expect(stalePatch({ status: 'read' }).status).toBe('expired')
  })
  it('LINE: บันทึกสลิปไม่มีชื่อ → บอกชื่อทีหลัง → ลงใบจองและแจ้งการเงินครบ', async () => {
    const custs = [{ id: 'c1', firstName: 'มานะ', lastName: 'ใจดี', phone: '0811111111', assignedTo: 'วิภา' }]
    const bk = { id: 'b1', customerId: 'c1', custName: 'มานะ ใจดี', phone: '0811111111', status: 'ยอดจองคงค้าง', bookingDeposit: 5000, bookingNo: 'BK1', salesName: 'วิภา', bookingDate: '2026-12-20' }
    let doc = { id: 'd1', code: 'abcde', status: 'read', category: 'payment_slip', title: 'สลิปโอน', summary: '5,000 บาท', lineUserId: 'U1', byName: 'วิภา', savedTo: {}, createdAt: '2026-12-24T00:50:00Z', pending: { slip: { amount: 5000, date: '2026-12-23', bank: 'SCB', ref: 'R1' } } }
    const w = []
    const dec = v => 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : 'integerValue' in v ? Number(v.integerValue) : 'nullValue' in v ? null : Object.values(v)[0]
    vi.stubGlobal('fetch', async (u, o = {}) => {
      if (o.body && (o.method === 'POST' || o.method === 'PATCH')) { const f = dec({ mapValue: { fields: JSON.parse(o.body).fields || {} } }); w.push([o.method, String(u), f]); if (/ai_documents\/d1/.test(u)) doc = { ...doc, ...f } }
      return { ok: true, status: 200, json: async () => ({ name: 'x/y/n1', fields: /customers\/c1/.test(u) ? { firstName: { stringValue: 'มานะ' }, lastName: { stringValue: 'ใจดี' }, phone: { stringValue: '0811111111' } } : {} }) }
    })
    const deps = { decode: dec, runQuery: async (_e, _t, c) => c === 'ai_documents' ? [doc, { id: 'd0', byName: 'วิภา', status: 'saved', category: 'customer_doc', createdAt: new Date().toISOString(), savedTo: { customerId: 'c1', customerName: 'มานะ ใจดี' } }] : c === 'customers' ? custs : c === 'bookings' ? [bk] : [], now: '2026-12-24T01:00:00Z', today: '2026-12-24', who: { userId: 'U1', name: 'วิภา', isOwner: false }, notify: async () => {} }
    const say = q => lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', parseDocCmd(q), deps)
    const a = await say('บันทึกเอกสาร abcde')
    expect(a.text).toContain('ยังไม่รู้ว่าเป็นของลูกค้าคนไหน')
    expect(a.quick).toContainEqual({ label: '👤 มานะ ใจดี', text: 'บันทึกเอกสาร abcde ของ มานะ ใจดี' }) // (v1.0.2976)
    expect(doc.status).toBe('saved'); expect(doc.pending?.slip?.amount).toBe(5000); expect(canLinkDoc(doc)).toBe(true)
    w.length = 0
    const b = await say('บันทึกเอกสาร abcde ของ มานะ')
    expect(b.text).toContain('มานะ')
    expect(w.find(([m, u]) => m === 'PATCH' && /bookings\/b1/.test(u))?.[2]?.paymentSlip?.amount, b.text).toBe(5000)
    expect(doc.savedTo.customerId).toBe('c1'); expect(doc.pending).toBe(null)
  })
})

describe('เลขใบจองในกระดาษไปตรงใบของคนอื่น', () => {
  const a = { id: 'a', bookingNo: 'BK-1001', custName: 'สมชาย ดีมาก', phone: '0811111111', customerId: 'ca', status: 'รอส่งมอบ' }
  const b = { id: 'b', bookingNo: 'BK-1007', custName: 'มานะ ใจดี', phone: '0822222222', customerId: 'cb', status: 'รอส่งมอบ' }
  const c = { id: 'cb', firstName: 'มานะ', lastName: 'ใจดี', phone: '0822222222' }
  it('ลูกค้ามีใบของตัวเอง → ใช้ใบของตัวเอง + บอกว่าเลขไม่ตรง', () => {
    for (const f of [bookingFormCheck, deliveryFormCheck, withdrawFormCheck]) { const r = f({ bookingNo: 'BK-1001' }, c, [a, b]); expect(r.booking.id, f.name).toBe('b'); expect(r.diffs.map(d => d.label)).toContain('เลขที่ใบจอง') }
  })
  it('ไม่มีใบของตัวเอง → เตือนชื่อไม่ตรง', () => {
    for (const f of [bookingFormCheck, deliveryFormCheck, withdrawFormCheck]) expect(f({ bookingNo: 'BK-1001' }, c, [a]).diffs[0], f.name).toMatchObject({ label: 'ชื่อลูกค้า', app: 'สมชาย ดีมาก' })
    expect(withdrawCheckLines(withdrawFormCheck({ bookingNo: 'BK-1001' }, c, [a])).join()).toContain('ชื่อลูกค้าไม่ตรง')
    expect(deliveryCheckLines(deliveryFormCheck({ bookingNo: 'BK-1001' }, c, [a])).join()).toContain('ชื่อลูกค้า')
  })
  it('คนเดียวกันไม่เตือน', () => {
    for (const x of [{ firstName: 'สมชาย', lastName: 'ดีมาก' }, { id: 'ca', firstName: 'ช.' }, { firstName: 'ชาย', phone: '081-111-1111' }, { firstName: 'สมชาย' }, null]) expect(bookingOfOther(a, x)).toBe(false)
    expect(bookingFormCheck({ bookingNo: 'BK-1001' }, { id: 'ca', firstName: 'สมชาย', lastName: 'ดีมาก' }, [a, b])).toMatchObject({ booking: { id: 'a' }, diffs: [] })
  })
})
