// (v1.0.2979) LINE: เพิ่มลีดใหม่แล้วมีเอกสารของคนนี้รออยู่ → บอกคำสั่ง + ปุ่มใส่แฟ้ม
import { describe, it, expect, vi, afterEach } from 'vitest'
import { howtoAsk, howtoText } from './saleHowto.js'
import { parseLineCommand, lineAddLead, waitDocQuick, lineMessages } from '../../workers/daily-report.js'
const enc = v => v == null ? { nullValue: null } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : typeof v === 'number' ? { doubleValue: v } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: v }
const doc = o => ({ category: 'payment_slip', title: 'สลิป', code: 'abcde', status: 'saved', savedTo: {}, byName: 'วิภา', pending: { customer: { name: 'มานะ ใจดี', phone: '' } }, ...o })
const run = async docs => {
  vi.stubGlobal('fetch', async (u, o = {}) => {
    const q = o.body && /runQuery/.test(String(u)) ? JSON.parse(o.body).structuredQuery?.from?.[0]?.collectionId : ''
    return { ok: true, status: 200, json: async () => q === 'ai_documents' ? docs.map((d, i) => ({ document: { name: `p/ai_documents/d${i}`, fields: enc(d).mapValue.fields } })) : q ? [] : { name: 'x/y/z' } }
  })
  return lineAddLead({ FIREBASE_PROJECT_ID: 'p' }, 't', 'ลีดใหม่ มานะ ใจดี 0812345678 S07', 'วิภา')
}
describe('v1.0.2979', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('มีเอกสารรออยู่ → คำสั่ง + ปุ่ม', async () => {
    const t = await run([doc({}), doc({ code: 'fghjk', byName: 'คนอื่น' }), doc({ code: 'mnpqr', pending: { customer: { name: 'สมศรี ดี' } } })])
    expect(t).toContain('✅ เพิ่มลีดแล้ว'); expect(t).toContain('รออยู่ 1 ใบ')
    expect(waitDocQuick(t)).toEqual([{ label: '📎 ใส่แฟ้มเลย', text: 'บันทึกเอกสาร abcde ของ 0812345678' }])
    expect(JSON.stringify(lineMessages(t, { quickItems: waitDocQuick(t) }))).toContain('ใส่แฟ้มเลย')
  })
  it('ไม่มีเอกสารรอ → ข้อความเดิม', async () => { const t = await run([]); expect(t).toContain('✅ เพิ่มลีดแล้ว'); expect(t).not.toContain('📎'); expect(waitDocQuick(t)).toEqual([]) })
  it('เอกสารที่ลูกค้าถามบ่อย', () => {
    const T = { 'เอกสารซื้อรถในนามบริษัทใช้อะไร': 'corpdocs', 'ซื้อในนามบริษัทได้ไหม': 'corpdocs', 'เอกสารคนค้ำใช้อะไรบ้าง': 'guardocs', 'เอกสารโอนรถเก่าใช้อะไร': 'transferdocs', 'สลิปเงินเดือนกี่เดือน': 'slipmonths', 'สเตทเมนต์ย้อนหลังกี่เดือน': 'slipmonths' }
    for (const [q, k] of Object.entries(T)) { expect(howtoAsk(q), q).toBe(k); expect(howtoText(k)).toContain('ก๊อปส่งลูกค้า') }
    for (const q of ['เงินเดือนเดือนนี้เท่าไหร่', 'มาลีซื้อในนามบริษัท', 'สลิปวันนี้กี่ใบ', 'ให้พ่อเป็นคนค้ำ']) expect(howtoAsk(q), q).not.toMatch(/docs$|slipmonths/)
  })
  it('ประโยคจริง', () => {
    const K = { 'ใครได้ใบเสนอแล้วยังไม่ลองขับ': 'notd', 'ใครพร้อมส่งมอบแล้ว': 'booklist', 'ใครซื้อครบ 3 ปีแล้ว': 'upgrade' }
    for (const [q, k] of Object.entries(K)) expect(parseLineCommand(q).kind, q).toBe(k)
    const T = { 'ใบเสนอมาลีเป็น pdf': 'quotelink', 'โปรของมาลีหมดเมื่อไหร่': 'promocust', 'มาลีรายได้ 30000 กู้ได้เท่าไหร่': 'budget', 'วันนี้ต้องส่งข้อความหาใคร': 'calllist', 'ขอรายการเอกสารไฟแนนซ์พนักงานประจำ': 'findocs' }
    for (const [q, t] of Object.entries(T)) expect(parseLineCommand(q).type, q).toBe(t)
  })
})
