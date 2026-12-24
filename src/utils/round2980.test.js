// (v1.0.2980) เอกสารมีชื่อ แต่ยังไม่มีลูกค้าในระบบ → พิมพ์เบอร์ใหม่ = เพิ่มลูกค้า
import { describe, it, expect, vi, afterEach } from 'vitest'
import { lineDocCommand, parseDocCmd } from '../../workers/lineDoc.js'
import { docNewCustomer } from './docReader.js'
describe('v1.0.2980', () => {
  afterEach(() => vi.unstubAllGlobals())
  const run = async (q, customer) => {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ name: 'x', fields: {} }) }))
    const doc = { id: 'd1', code: 'abcde', status: 'saved', category: 'customer_doc', title: 'สลิป', lineUserId: 'U1', savedTo: {}, pending: { customer } }
    return lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', parseDocCmd(q), { decode: v => Object.values(v)[0], runQuery: async (_e, _t, c) => c === 'ai_documents' ? [doc] : c === 'customers' ? [{ id: 'c1', firstName: 'มานะ', phone: '0811111111' }] : [], now: '2026-12-24T01:00:00Z', today: '2026-12-24', who: { userId: 'U1', name: 'วิภา', isOwner: false } })
  }
  it('LINE: เบอร์ใหม่ → ปุ่มเพิ่มลูกค้าใหม่พร้อมชื่อจากเอกสาร', async () => {
    const a = await run('บันทึกเอกสาร abcde ของ 0877777777', { name: 'สมศรี ดี', phone: '', docTypes: [] })
    expect(a.quick).toEqual([{ label: '➕ เพิ่มลูกค้าใหม่', text: 'ลีดใหม่ สมศรี ดี 0877777777' }])
  })
  it('พิมพ์ชื่อที่ไม่มี (ไม่ใช่เบอร์) → ข้อความเดิม', async () => {
    const a = await run('บันทึกเอกสาร abcde ของ ไม่มีจริง', { name: 'สมศรี ดี', phone: '', docTypes: [] })
    expect(a.text).toContain('ไม่พบลูกค้า'); expect(a.quick).toEqual([])
  })
  it('เบอร์ไม่ครบไม่เพิ่ม', () => { expect(docNewCustomer({ category: 'customer_doc', customer: { name: 'สมศรี', phone: '08777' } })).toBe(null) })
})
