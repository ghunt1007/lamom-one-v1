// (v1.0.2921) บันทึกเอกสารรถเทิร์น/เอกสารลูกค้าใน LINE → ปุ่มออกใบเสนอราคา
import { it, expect, vi, afterEach } from 'vitest'
import { lineDocCommand } from './lineDoc.js'
import { parseLineCommand } from './daily-report.js'
import { parseDocReply, docPending } from '../src/utils/docReader.js'

const cust = { id: 'c1', firstName: 'มานะ', lastName: 'ใจดี', phone: '0811111111', interestedModel: 'S05', assignedTo: 'เอ' }
async function save(raw, more = {}) {
  const res = parseDocReply(JSON.stringify({ title: 'เอกสาร', summary: 's', keyPoints: [], ...raw }))
  const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: res.category, title: res.title, summary: 's', pending: docPending(res) }
  vi.stubGlobal('fetch', vi.fn(async (u, o) => o?.method ? { ok: true, json: async () => ({ name: 'x/y/n1' }) }
    : /customers\/c1/.test(u) ? { ok: true, json: async () => ({ name: 'x/customers/c1', fields: cust }) } : { ok: false, status: 404, json: async () => ({}) }))
  const deps = { runQuery: async (e, t, col) => ({ ai_documents: [doc], customers: [cust], ...more })[col] || [], decode: x => x, today: '2026-12-24', now: '2026-12-24T00:00:00Z', who: { userId: 'U1', name: 'เอ', isOwner: false }, tellOwner: async () => true }
  return lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code: 'ab3cd', pick: 0 }, deps)
}
afterEach(() => vi.unstubAllGlobals())
const customer = { name: 'มานะ ใจดี', phone: '0811111111', docTypes: ['เล่มทะเบียนรถ'] }
const btn = r => r.quick.find(x => /^ออกใบเสนอ/.test(x.text))

it('รถเทิร์น → ปุ่มออกใบเสนอ ใช้คำสั่งเดิมได้จริง', async () => {
  const r = await save({ category: 'trade_in', car: { brand: 'Toyota', model: 'Vios', year: 2018 }, customer })
  expect(btn(r)?.text).toBe('ออกใบเสนอ 0811111111 S05')
  expect(JSON.stringify(parseLineCommand(btn(r).text))).toContain('0811111111')
  expect(r.quick.every(q => [...q.label].length <= 20)).toBe(true)
})
it('มีใบจองค้างอยู่ → ไม่ชวนออกใบเสนอ', async () => {
  const r = await save({ category: 'trade_in', car: { brand: 'Toyota', model: 'Vios', year: 2018 }, customer }, { bookings: [{ id: 'b1', customerId: 'c1', status: 'รอส่งมอบ' }] })
  expect(r.text).toContain('บันทึกแล้ว'); expect(btn(r)).toBeUndefined()
})
it('(v1.0.2924) ไฟแนนซ์ไม่ผ่าน → ปุ่มยื่นธนาคารถัดไป มี/ไม่มีใบยื่นในแอป', async () => {
  const banks = ['กสิกรไทย', 'กรุงศรี ออโต้', 'ทิสโก้'].map((name, i) => ({ id: 'k' + i, name })), raw = { category: 'finance_result', finance: { bank: 'กสิกร', result: 'rejected' }, customer: { ...customer, docTypes: [] } }
  const app = { customerId: 'c1', custName: 'มานะ ใจดี', submittedDate: '2026-12-15' }
  for (const [apps, bank] of [[[], 'กรุงศรี ออโต้'], [[{ ...app, id: 'f1', bank: 'กสิกร', status: 'submitted' }, { ...app, id: 'f2', bank: 'กรุงศรี', status: 'rejected' }], 'ทิสโก้']]) {
    const q = (await save(raw, { finance_banks: banks, finance_applications: apps })).quick.find(x => /^ยื่นไฟแนนซ์/.test(x.text))
    expect(q?.text).toBe(`ยื่นไฟแนนซ์ 0811111111 ${bank}`)
    expect(parseLineCommand(q.text)).toMatchObject({ type: 'finapply', q: '0811111111', bank })
  }
})
