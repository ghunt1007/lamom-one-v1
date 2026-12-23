// (v1.0.2905) เอกสารของลูกค้าที่ยังไม่มีในระบบ ส่งทาง LINE → "✅ บันทึก" ครั้งเดียว เพิ่มลูกค้า + ผูกเอกสาร + ลงนัดทดลองขับ
import { it, expect, vi, afterEach } from 'vitest'
import { lineDocCommand } from './lineDoc.js'
import { parseDocReply, docPending } from '../src/utils/docReader.js'

afterEach(() => vi.unstubAllGlobals())
async function run(customers, customer) {
  const res = parseDocReply(JSON.stringify({ category: 'testdrive_form', title: 'ใบขอทดลองขับ', summary: 's', keyPoints: ['k'], customer, td: { model: 'S05', date: '2026-12-24', time: '14:00', signed: true } }))
  const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: res.category, title: res.title, summary: res.summary, companyId: 'c1', pending: docPending(res) }, calls = [], added = []
  vi.stubGlobal('fetch', vi.fn(async (url, o) => {
    if (o?.method === 'POST') calls.push([String(url).match(/documents\/([a-z_]+)/)?.[1], JSON.parse(o.body).fields])
    return o?.method ? { ok: true, json: async () => ({ name: 'x/y/n' + calls.length }) } : { ok: false, status: 404, json: async () => ({}) }
  }))
  const deps = { runQuery: async (e, t, col) => ({ ai_documents: [doc], customers })[col] || [], decode: x => x, today: '2026-12-23', now: '2026-12-23T03:00:00Z', who: { userId: 'U1', name: 'เอ', isOwner: false }, tellOwner: async () => {},
    addLead: async (e, t, text, seller) => { added.push([text, seller]); customers.push({ id: 'cNew', firstName: 'สมใจ', lastName: 'ใหม่มาก', phone: '0895551234', assignedTo: seller }); return '✅ เพิ่มลีดแล้ว' } }
  return { r: await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code: 'ab3cd', pick: 0 }, deps), calls, added }
}
it('ชื่อ+เบอร์ครบ → เพิ่มลูกค้าใหม่ในชื่อเซลส์ที่ส่ง และลงนัดทดลองขับ', async () => {
  const { r, calls, added } = await run([], { name: 'สมใจ ใหม่มาก', phone: '0895551234' })
  expect(added).toEqual([['ลีดใหม่ สมใจ ใหม่มาก 0895551234 S05', 'เอ']])
  expect(r.text).toContain('➕ เพิ่มลูกค้าใหม่ สมใจ ใหม่มาก')
  const td = calls.find(c => c[0] === 'test_drives')[1]
  expect(td.customerId.stringValue).toBe('cNew'); expect(td.time.stringValue).toBe('14:00')
})
it('ไม่มีเบอร์ → ไม่เพิ่มเอง บอกวิธีเพิ่ม', async () => {
  const { r, added } = await run([], { name: 'สมใจ ใหม่มาก', phone: '' })
  expect(added).toHaveLength(0); expect(r.text).toContain('ลีดใหม่')
})
