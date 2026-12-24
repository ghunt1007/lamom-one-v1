// (v1.0.2902) 🔗 ส่งเอกสารงานอื่นๆ ทาง LINE → ลงหน้าที่ใช้จริง
import { describe, it, expect, vi, afterEach } from 'vitest'
import { lineDocCommand, docReadReply } from './lineDoc.js'
import { parseDocReply, docPending } from '../src/utils/docReader.js'
import { LINK_CATEGORIES, SECRET_LINKS } from '../src/utils/docLinks.js'
import { LINK_SAMPLES as SAMPLES } from '../src/utils/docLinks.samples.js'

const read = (category, link) => parseDocReply(JSON.stringify({ category, title: 'เอกสาร', summary: 's', keyPoints: ['k'], link }))
const staff = [{ id: 's1', firstName: 'สมชาย', lastName: 'ใจดี', nickname: 'บี' }, { id: 's2', firstName: 'วิภา', lastName: 'สุขใจ' }]
async function save(k, more = {}, who = { userId: 'U1', name: 'เอ', isOwner: false }) {
  const res = read(k, SAMPLES[k]), calls = [], told = []
  const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: k, title: res.title, summary: res.summary, companyId: 'c1', pending: docPending(res) }
  vi.stubGlobal('fetch', vi.fn(async (url, o) => {
    if (o?.method === 'POST') calls.push([String(url).match(/documents\/([a-z_]+)/)?.[1], JSON.parse(o.body).fields])
    return o?.method ? { ok: true, json: async () => ({ name: 'x/y/n' + calls.length }) } : { ok: false, status: 404, json: async () => ({}) }
  }))
  const deps = { runQuery: async (e, t, col) => ({ ai_documents: [doc], staff, vehicles: [{ id: 'v1', vin: 'LVTDB123456789012', model: 'S07', location: 'โชว์รูม' }], ...more })[col] || [], decode: x => x, today: '2026-12-24', now: '2026-12-24T00:00:00Z', who, tellOwner: async m => { told.push(m) } }
  return { r: await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code: 'ab3cd', pick: 0 }, deps), calls, told }
}
afterEach(() => vi.unstubAllGlobals())

describe('LINE link documents', () => {
  it('reading reply: every kind explains itself; secret kinds never offer save', () => {
    for (const k of LINK_CATEGORIES) {
      const r = docReadReply(read(k, SAMPLES[k]), { code: 'ab3cd', today: '2026-12-24', isOwner: ['shop_faq', 'used_buy'].includes(k) })
      expect(r.text, k).not.toMatch(/undefined|null|NaN|\[object/)
      expect(r.quick.some(q => /^บันทึกเอกสาร/.test(q.text)), k).toBe(!SECRET_LINKS.includes(k))
      expect(r.quick.length).toBeLessThanOrEqual(13)
      for (const q of r.quick) expect([...q.label].length, `${k}: ${q.label}`).toBeLessThanOrEqual(20)
    }
    const lv = docReadReply(read('leave_form', { ...SAMPLES.leave_form, from: '2099-12-25', to: '2099-12-26' }), { code: 'ab3cd', today: '2026-12-24' })
    expect(lv.quick.some(q => q.text === 'ขอลาป่วย 25/12-26/12')).toBe(true)
    expect(lv.text).not.toContain('ไข้หวัด')
  })
  for (const k of LINK_CATEGORIES.filter(k => !SECRET_LINKS.includes(k) && !['booking_change', 'gift_form', 'shop_faq', 'red_plate', 'shop_receipt', 'used_buy'].includes(k))) it(`${k}: saved to its page`, async () => {
    const { r, calls } = await save(k)
    expect(r.text).not.toMatch(/undefined|\[object|⚠️ บันทึกไม่/)
    const cols = calls.map(c => c[0])
    expect(cols.some(c => !['tasks', 'kb_articles', 'rag_chunks', 'notifications'].includes(c)), cols.join()).toBe(true)
    const main = calls.find(c => !['tasks', 'kb_articles', 'rag_chunks', 'notifications'].includes(c[0]))[1]
    expect(main.companyId.stringValue).toBe('c1'); expect(main.aiDocId.stringValue).toBe('d1')
  })
  it('gift_form: items go into the booking, plus a prepare task (no booking = nothing written)', async () => {
    const bk = { id: 'b1', bookingNo: 'BK-9', custName: 'สมศรี ทดสอบ', phone: '0812345678', model: 'S05', price: 799000, status: 'รอรถ', deliveryDate: '2026-12-30', salesName: 'เอ' }
    const { r, calls } = await save('gift_form', { bookings: [bk] })
    expect(r.text).toContain('🛒 ลูกค้าซื้อ ชุดแต่งรอบคัน 15,000 บาท')
    const patch = vi.mocked(fetch).mock.calls.find(c => c[1]?.method === 'PATCH' && String(c[0]).includes('/bookings/b1'))
    expect(patch[1].body).toContain('ฟิล์มกรองแสง')
    expect(calls.map(c => c[0])).toContain('tasks')
    const none = await save('gift_form')
    expect(none.calls.filter(c => c[0] === 'tasks')).toHaveLength(0); expect(none.r.text).toContain('ไม่พบใบจอง')
  })
  it('red_plate: fills the booking (never an extra row)', async () => {
    const { calls } = await save('red_plate', { bookings: [{ id: 'b1', bookingNo: 'BK-9', custName: 'สมศรี ทดสอบ', phone: '0812345678', status: 'ส่งมอบแล้ว' }] })
    expect(calls.filter(c => c[0] === 'bookings')).toHaveLength(0)
    expect(vi.mocked(fetch).mock.calls.find(c => c[1]?.method === 'PATCH' && String(c[0]).includes('/bookings/b1'))[1].body).toContain('ก-0041')
  })
  it('shop_receipt: cash receipt queues for finance on the booking, never an expense', async () => {
    const { r, calls } = await save('shop_receipt', { bookings: [{ id: 'b1', bookingNo: 'BK-9', custName: 'สมศรี ทดสอบ', phone: '0812345678', status: 'รอรถ', bookingDeposit: 5000 }] })
    expect(calls.filter(c => ['bookings', 'expense_receipts'].includes(c[0]))).toHaveLength(0)
    const body = vi.mocked(fetch).mock.calls.find(c => c[1]?.method === 'PATCH' && String(c[0]).includes('/bookings/b1'))[1].body
    expect(body).toContain('RC-2569/118'); expect(body).toContain('รอการเงินยืนยัน'); expect(r.text).toContain('🧾 ใส่ใบเสร็จในใบจองแล้ว 1 ใบ')
  })
  it('used_buy: owner only → used car stock', async () => {
    expect((await save('used_buy')).calls).toHaveLength(0)
    const { calls } = await save('used_buy', {}, { userId: 'U1', name: 'กอล์ฟ', isOwner: true })
    expect(calls.find(c => c[0] === 'used_cars')[1].appraisal).toEqual({ integerValue: '290000' })
  })
  it('shop_faq: only the owner/manager can save', async () => {
    const no = await save('shop_faq'); expect(no.calls).toHaveLength(0); expect(no.r.text).toContain('ให้เจ้าของหรือผู้จัดการ')
    const { calls } = await save('shop_faq', {}, { userId: 'U1', name: 'กอล์ฟ', isOwner: true })
    expect(calls.filter(c => c[0] === 'kb_articles').map(c => c[1].cat.stringValue)).toEqual(['faq'])
  })
  it('secret kinds: nothing is written', async () => {
    for (const k of SECRET_LINKS) expect((await save(k)).calls, k).toHaveLength(0)
  })
  it('meeting: tasks go to the right people; second send adds nothing', async () => {
    const { calls } = await save('meeting_notes')
    expect(calls.filter(c => c[0] === 'tasks').map(c => c[1].assignedTo.stringValue)).toEqual(['สมชาย ใจดี', 'วิภา สุขใจ'])
    const again = await save('meeting_notes', { meeting_minutes: [{ title: 'ประชุมเช้า', date: '2026-12-24' }] })
    expect(again.calls.filter(c => ['tasks', 'meeting_minutes'].includes(c[0]))).toHaveLength(0)
    expect(again.r.text).toContain('ไม่เพิ่มซ้ำ')
  })
  it('bill sent by staff tells the owner', async () => {
    expect((await save('vendor_bill')).told.join()).toContain('ร้านป้าย')
  })
})
