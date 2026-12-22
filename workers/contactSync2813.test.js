// (v1.0.2813) เปลี่ยนเบอร์ลูกค้า → งานที่ค้างใช้เบอร์ใหม่
import { describe, it, expect, vi, afterEach } from 'vitest'
import { lineSetPhone } from './daily-report.js'
import { contactDocPatch, contactChanged } from '../src/utils/contactSync.js'
const S = v => ({ stringValue: String(v) })
afterEach(() => vi.unstubAllGlobals())
const A = { firstName: 'วิภา', lastName: 'ใจดี', phone: '081-111-1111' }, B = { ...A, phone: '0822222222' }

describe('contactDocPatch', () => {
  it('แก้เฉพาะใบที่ค้างและยังใช้เบอร์เดิม', () => {
    expect(contactDocPatch('followups', { status: 'pending', phone: '0811111111', customerName: 'วิภา ใจดี' }, A, B)).toEqual({ phone: '0822222222' })
    expect(contactDocPatch('followups', { status: 'pending', phone: '' }, { ...A, phone: '' }, B)).toEqual({ phone: '0822222222' })
    expect(contactDocPatch('followups', { status: 'done', phone: '0811111111' }, A, B)).toBe(null)
    expect(contactDocPatch('quotations', { status: 'sent', phone: '0833333333' }, A, B)).toBe(null)
    expect(contactDocPatch('bookings', { status: 'x', phone: '0811111111' }, A, B)).toBe(null)
    expect(contactDocPatch('appointments', { status: 'scheduled', phone: '0811111111', custName: 'วิภา  ใจดี' }, A, { ...A, firstName: 'วิภาวี' })).toEqual({ custName: 'วิภาวี ใจดี' })
  })
  it('ลบเบอร์ออก/ไม่เปลี่ยนอะไร = ไม่ต้องแก้ตาม', () => {
    expect([contactChanged(A, { ...A, phone: '' }), contactChanged(A, { ...A, phone: '0811111111' }), contactChanged(A, B)]).toEqual([false, false, true])
  })
})
describe('LINE เปลี่ยนเบอร์', () => {
  it('ลูกค้า + นัด + ทดลองขับที่ค้างเปลี่ยนตาม', async () => {
    const patched = []
    const doc = (col, id, f) => ({ document: { name: `projects/p/databases/(default)/documents/${col}/${id}`, fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, S(v)])) } })
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
      const u = String(url), ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
      if (u.endsWith(':runQuery')) {
        const col = JSON.parse(opt.body).structuredQuery.from[0].collectionId
        if (col === 'customers') return ok([doc(col, 'c1', A)])
        if (col === 'followups') return ok([doc(col, 'f1', { customerId: 'c1', status: 'pending', phone: '0811111111' }), doc(col, 'f2', { customerId: 'c1', status: 'done', phone: '0811111111' })])
        if (col === 'test_drives') return ok([doc(col, 't1', { customerId: 'c1', status: 'scheduled', phone: '0811111111' })])
        return ok([])
      }
      if (opt.method === 'PATCH') patched.push([u.split('/documents/')[1].split('?')[0], JSON.parse(opt.body).fields.phone])
      return ok({})
    }))
    const r = await lineSetPhone({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { q: 'วิภา', phone: '0822222222' }, '')
    expect(patched).toEqual([['customers/c1', S('0822222222')], ['followups/f1', S('0822222222')], ['test_drives/t1', S('0822222222')]])
    expect(r).toContain('2 รายการใช้ข้อมูลใหม่แล้ว')
  })
})
