import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateKeyPairSync, createHmac } from 'node:crypto'
import worker, { parseLineCommand } from './daily-report.js'
import { parseQuoteResult, guessLostReason, pickQuoteForResult } from '../src/utils/quoteResultCmd.js'

describe('parseQuoteResult (v1.0.1895)', () => {
  it('parses', () => {
    expect(parseQuoteResult('ใบเสนอ สมชาย ตกลง')).toEqual({ act: 'accept', q: 'สมชาย', note: '' })
    expect(parseQuoteResult('ใบเสนอราคา คุณสมชาย ใจดี ไม่เอา แพงไป')).toEqual({ act: 'reject', q: 'สมชาย ใจดี', note: 'แพงไป', reason: 'ราคาสูงไป' })
    expect(parseQuoteResult('ใบเสนอ วิภา ส่งแล้ว').act).toBe('sent')
    expect(parseQuoteResult('ใบเสนอราคาค้างอยู่กี่ใบ')).toBe(null)
    expect(guessLostReason('ไปออก BYD')).toBe('ไปซื้อที่อื่น/ยี่ห้ออื่น')
    expect(guessLostReason('')).toBe('อื่นๆ')
    expect(parseLineCommand('ใบเสนอ สมชาย ตกลง')).toMatchObject({ type: 'quoteresult', act: 'accept' })
    expect(parseLineCommand('ใบเสนอราคาค้างอยู่กี่ใบ')).toMatchObject({ type: 'quote' })
  })
  it('picks open quotes only', () => {
    const rows = [{ id: 'a', customerName: 'สมชาย', status: 'sent', createdDate: '2026-12-01' }, { id: 'b', customerName: 'สมชาย', status: 'rejected' }, { id: 'c', customerName: 'สมชาย', status: 'accepted', bookingId: 'x' }, { id: 'd', customerName: 'สมชาย', status: 'draft', createdDate: '2026-12-03' }]
    expect(pickQuoteForResult(rows, 'สมชาย').map(r => r.id)).toEqual(['d', 'a'])
  })
})

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const SECRET = 'test-secret'
const env = {
  FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_SECRET: SECRET, LINE_CHANNEL_ACCESS_TOKEN: 'lt', ALLOWED_ORIGIN: 'https://app.test', LINE_TARGET_ID: 'OWNER',
  FIRESTORE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'sa@test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
}
const S = v => ({ stringValue: v })
const doc = (col, id, fields) => ({ document: { name: `projects/p/databases/(default)/documents/${col}/${id}`, fields } })
let calls, replies
function mock(data) {
  calls = []; replies = []
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const u = String(url), body = opt.body && typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
    calls.push({ url: u, method: opt.method, body })
    const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.includes('/line_sales_targets/SELLER')) return ok({ fields: { name: S('เอ') } })
    if (u.includes('oauth2.googleapis.com/token')) return ok({ access_token: 'tok', expires_in: 3600 })
    if (u.includes('api.line.me/v2/bot/message/reply')) { replies.push(body.messages.map(m => m.text).join('\n')); return ok({}) }
    if (u.includes('api.line.me')) return ok({ totalUsage: 0, value: 1000 })
    if (u.endsWith(':runQuery')) { const col = body.structuredQuery.from[0].collectionId; return ok((data[col] || []).map(([id, f]) => doc(col, id, f))) }
    if (opt.method === 'PATCH' || u.endsWith(':commit') || (opt.method === 'POST' && u.endsWith('/followups'))) return ok({})
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
  }))
}
async function say(text, userId = 'OWNER') {
  const raw = JSON.stringify({ events: [{ type: 'message', replyToken: 'r', source: { type: 'user', userId }, message: { type: 'text', text } }] })
  const sig = createHmac('sha256', SECRET).update(raw).digest('base64')
  const res = await worker.fetch(new Request('https://w.test/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': sig, 'Content-Type': 'application/json' }, body: raw }), env)
  expect(res.status).toBe(200)
  return replies.at(-1) || ''
}
afterEach(() => vi.unstubAllGlobals())

describe('LINE ใบเสนอ <ชื่อ> ตกลง/ไม่เอา (v1.0.1895)', () => {
  const data = {
    quotations: [['q1', { customerName: S('วิภา ทดสอบ'), status: S('sent'), salesperson: S('เอ'), vehicleLabel: S('DEEPAL S07'), createdDate: S('2026-12-01') }], ['q2', { customerName: S('วิภา อื่น'), status: S('sent'), salesperson: S('บี'), createdDate: S('2026-12-01') }]],
    followups: [['f1', { sourceQuotationId: S('q1'), status: S('pending') }]],
  }
  it('seller accepts own quote → link to booking', async () => {
    mock(data)
    const r = await say('ใบเสนอ วิภา ตกลง', 'SELLER')
    expect(r).toContain('🎉 ลูกค้าตกลงแล้ว: 📄 วิภา ทดสอบ · DEEPAL S07')
    expect(r).toContain('https://app.test/crm/bookings?fromQuote=q1')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/quotations/q1'))
    expect(p.body.fields.status.stringValue).toBe('accepted')
    expect(calls.find(c => c.method === 'PATCH' && c.url.includes('/followups/f1')).body.fields.result.stringValue).toBe('ลูกค้าตกลงตามใบเสนอราคา')
  })
  it('reject closes quote + follow-up', async () => {
    mock(data)
    const r = await say('ใบเสนอ วิภา ไม่เอา ไปออก BYD', 'SELLER')
    expect(r).toContain('เหตุผล: ไปซื้อที่อื่น/ยี่ห้ออื่น')
    expect(r).toContain('💡 ลูกค้าซื้อที่อื่นแล้ว ปิดลูกค้า พิมพ์: เสียดีล วิภา ซื้อที่อื่น') // v1.0.1934
    expect(calls.find(c => c.method === 'PATCH' && c.url.includes('/quotations/q1')).body.fields.rejectReason.stringValue).toBe('ไปซื้อที่อื่น/ยี่ห้ออื่น')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/followups/f1'))).toBe(true)
  })
  it('not ready → recall follow-up +30d (v1.0.1936)', async () => {
    mock(data)
    const r = await say('ใบเสนอ วิภา ไม่เอา ยังไม่พร้อม ปีหน้า', 'SELLER')
    const post = calls.find(c => c.method === 'POST' && /\/followups$/.test(c.url))
    expect(post.body.fields.purpose.stringValue).toBe('ถามความพร้อมอีกครั้ง')
    expect(r).toContain('📅 นัดถามใหม่ให้แล้ว')
  })
  it('owner sees both → asks to be specific', async () => {
    mock(data)
    expect(await say('ใบเสนอ วิภา ตกลง')).toContain('พบหลายราย')
  })
})

describe('LINE ใบเสนอ <ชื่อ> ต่ออายุ (v1.0.1900)', () => {
  it('extends validUntil 30 days', async () => {
    expect(parseQuoteResult('ใบเสนอ วิภา ต่ออายุ').act).toBe('extend')
    mock({ quotations: [['q1', { customerName: S('วิภา ทดสอบ'), status: S('sent'), salesperson: S('เอ'), createdDate: S('2026-11-01') }]] })
    const r = await say('ใบเสนอ วิภา ต่ออายุ', 'SELLER')
    expect(r).toContain('✅ ต่ออายุใบเสนอราคาแล้ว')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/quotations/q1'))
    expect(p.body.fields.validUntil.stringValue).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(p.body.fields.status).toBeUndefined()
  })
})

describe('LINE ใบเสนอ <ชื่อ> ส่งแล้ว → นัดโทรถามผล (v1.0.1915)', () => {
  it('marks sent and adds a 2-day call follow-up', async () => {
    mock({ quotations: [['q1', { customerName: S('วิภา ทดสอบ'), customerId: S('c1'), status: S('draft'), salesperson: S('เอ'), vehicleLabel: S('DEEPAL S07'), createdDate: S('2026-12-01') }]] })
    const r = await say('ใบเสนอ วิภา ส่งแล้ว', 'SELLER')
    expect(r).toContain('✅ บันทึกว่าส่งใบเสนอราคาแล้ว')
    expect(r).toContain('📞 นัดโทรถามผลให้แล้ว')
    const f = calls.find(c => c.method === 'POST' && c.url.endsWith('/followups'))
    expect(f.body.fields.sourceQuotationId.stringValue).toBe('q1')
    expect(f.body.fields.salesperson.stringValue).toBe('เอ')
    expect(f.body.fields.purpose.stringValue).toBe('ติดตามใบเสนอราคา')
    expect(f.body.fields.customerId.stringValue).toBe('c1')
  })
})

import { rejectNextStep } from '../src/utils/quoteResultCmd.js'
describe('rejectNextStep (v1.0.1934)', () => {
  it('per reason', () => {
    expect(rejectNextStep('ราคาสูงไป', 'วิภา', 'S07 (2024)')).toBe('💡 ยังพอช่วยได้ — ขอส่วนลดเพิ่ม พิมพ์: ขอส่วนลด วิภา S07 <ยอด>')
    expect(rejectNextStep('ยังไม่พร้อมซื้อ', 'วิภา')).toContain('นัด วิภา 30วัน')
    expect(rejectNextStep('อื่นๆ', 'วิภา')).toBe('')
  })
})

import { thinkDays } from '../src/utils/quoteResultCmd.js'
describe('ใบเสนอ <ชื่อ> ยังคิดอยู่ (v1.0.1948)', () => {
  it('parses days', () => {
    expect(parseQuoteResult('ใบเสนอ วิภา ยังคิดอยู่')).toMatchObject({ act: 'think', q: 'วิภา', days: 3 })
    expect(parseQuoteResult('ใบเสนอ วิภา ขอคิดก่อน 7วัน').days).toBe(7)
    expect(thinkDays('อาทิตย์หน้า')).toBe(7)
    expect(thinkDays('2 สัปดาห์')).toBe(14)
    expect(thinkDays('พรุ่งนี้')).toBe(1)
    expect(thinkDays('99 วัน')).toBe(30)
  })
  it('moves the existing quote follow-up', async () => {
    mock({ quotations: [['q1', { customerName: S('วิภา ทดสอบ'), status: S('sent'), salesperson: S('เอ'), createdDate: S('2026-12-01') }]], followups: [['f1', { sourceQuotationId: S('q1'), status: S('pending') }]] })
    const r = await say('ใบเสนอ วิภา ยังคิดอยู่ รอคุยกับแฟน', 'SELLER')
    expect(r).toContain('🤔 รับทราบ ลูกค้ายังคิดอยู่')
    expect(r).toContain('เลื่อนนัดโทรถามผลเป็น')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/followups/f1'))
    expect(p.body.fields.dueDate.stringValue).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(p.body.fields.note.stringValue).toContain('รอคุยกับแฟน')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/quotations/'))).toBe(false)
  })
  it('creates a follow-up when none', async () => {
    mock({ quotations: [['q1', { customerName: S('วิภา ทดสอบ'), status: S('sent'), salesperson: S('เอ'), createdDate: S('2026-12-01') }]] })
    const r = await say('ใบเสนอ วิภา ยังคิดอยู่ 7วัน', 'SELLER')
    expect(r).toContain('📞 นัดโทรถามผลเป็น')
    const f = calls.find(c => c.method === 'POST' && c.url.endsWith('/followups'))
    expect(f.body.fields.sourceQuotationId.stringValue).toBe('q1')
  })
})

describe('ใบเสนอ <ชื่อ> เฉยๆ → ใบของลูกค้าคนนั้น (v1.0.1952)', () => {
  it('routes', () => {
    expect(parseLineCommand('ใบเสนอ วิภา')).toMatchObject({ type: 'quoteresult', act: 'show', q: 'วิภา' })
    expect(parseLineCommand('ใบเสนอราคา คุณวิภา ทดสอบ')).toMatchObject({ type: 'quoteresult', act: 'show', q: 'วิภา ทดสอบ' })
    for (const t of ['ใบเสนอ ค้าง', 'ใบเสนอ ของฉัน', 'ใบเสนอ เดือนนี้', 'ใบเสนอ ทั้งหมด', 'ใบเสนอ ล่าสุด']) expect(parseLineCommand(t).type).toBe('quote')
    expect(parseLineCommand('ยอดใบเสนอ').type).toBe('quote')
  })
  it('shows status line', async () => {
    mock({ quotations: [['q1', { customerName: S('วิภา ทดสอบ'), status: S('sent'), salesperson: S('เอ'), createdDate: S('2026-12-01'), finalPrice: { integerValue: '1000000' } }]] })
    const r = await say('ใบเสนอ วิภา', 'SELLER')
    expect(r).toContain('ตอบผล: ใบเสนอ วิภา ตกลง / ไม่เอา / ยังคิดอยู่')
  })
})

describe('พิมพ์ผลใบเสนอแบบพูด (v1.0.1962)', () => {
  it('parses', () => {
    expect(parseQuoteResult('ใบเสนอ วิภา ตกลงแล้ว')).toMatchObject({ act: 'accept', q: 'วิภา' })
    expect(parseQuoteResult('ใบเสนอ วิภา ลูกค้าไม่เอา แพง')).toMatchObject({ act: 'reject', reason: 'ราคาสูงไป' })
    expect(parseQuoteResult('ใบเสนอ วิภา ส่งแล้วครับ')).toMatchObject({ act: 'sent' })
    expect(parseQuoteResult('ใบเสนอ วิภา ไม่เอา ไปซื้อ BYD ครับ')).toMatchObject({ act: 'reject', note: 'ไปซื้อ BYD' })
    expect(parseQuoteResult('ส่งใบเสนอ วิภา แล้ว')).toMatchObject({ act: 'sent', q: 'วิภา' })
    expect(parseQuoteResult('ส่งใบเสนอให้คุณวิภาเรียบร้อยแล้ว')).toMatchObject({ act: 'sent', q: 'วิภา' })
    expect(parseQuoteResult('ส่งใบเสนอราคาแล้ว')).toBe(null)
    expect(parseQuoteResult('ส่งใบเสนอให้ลูกค้าแล้ว')).toBe(null)
  })
})

describe('ตัดคำลงท้ายสุภาพ (v1.0.1963)', () => {
  it('commands with ครับ/ค่ะ', () => {
    expect(parseLineCommand('ขอส่วนลด วิภา S07 20000 ครับ')).toMatchObject({ type: 'discreq', amount: 20000 })
    expect(parseLineCommand('ออกใบเสนอ วิภา S07 ค่ะ')).toMatchObject({ type: 'quotecreate', words: 'วิภา S07' })
    expect(parseLineCommand('เสียดีล วิภา ซื้อที่อื่นครับ')).toMatchObject({ type: 'lost', reason: 'ซื้อที่อื่น' })
    expect(parseLineCommand('รับ BK1000 ขอสลิปเพิ่มครับ')).toMatchObject({ type: 'ack', note: 'ขอสลิปเพิ่มครับ' })
  })
})

describe('ชื่อขึ้นก่อน มาแล้ว/ไม่มา (v1.0.1966)', () => {
  it('parses', () => {
    expect(parseLineCommand('วิภามาแล้ว')).toMatchObject({ type: 'apptarrive', act: 'arrived', q: 'วิภา' })
    expect(parseLineCommand('คุณวิภา มาถึงโชว์รูมแล้วครับ')).toMatchObject({ type: 'apptarrive', act: 'arrived', q: 'วิภา' })
    expect(parseLineCommand('วิภา ไม่มาตามนัด')).toMatchObject({ type: 'apptarrive', act: 'noshow' })
    expect(parseLineCommand('ลูกค้ามาแล้ว').type).not.toBe('apptarrive')
    expect(parseLineCommand('รถมาแล้ว').type).not.toBe('apptarrive')
  })
})

describe('ชื่อขึ้นก่อน ทดลองขับแล้ว <ผล> (v1.0.1967)', () => {
  it('parses', () => {
    expect(parseLineCommand('วิภา ทดลองขับแล้ว สนใจมาก ชอบช่วงล่าง')).toMatchObject({ type: 'tdresult', q: 'วิภา', result: 'interested', note: 'ชอบช่วงล่าง' })
    expect(parseLineCommand('วิภาขับแล้วสนใจ')).toMatchObject({ type: 'tdresult', q: 'วิภา', result: 'interested' })
    expect(parseLineCommand('ใครทดลองขับแล้วสนใจบ้าง').type).not.toBe('tdresult')
  })
})

describe('ใบเสนอ <ชื่อ> ที่ปิดไปแล้ว (v1.0.1969)', () => {
  it('shows latest closed status', async () => {
    mock({ quotations: [['q1', { customerName: S('วิภา ทดสอบ'), status: S('rejected'), rejectReason: S('ราคาสูงไป'), salesperson: S('เอ'), vehicleLabel: S('S07'), createdDate: S('2026-12-01') }]] })
    const r = await say('ใบเสนอ วิภา', 'SELLER')
    expect(r).toContain('❌ ไม่เอา (ราคาสูงไป)')
    expect(r).toContain('ออกใบเสนอ วิภา <รุ่น>')
  })
})

describe('v1.0.1976 LINE short quote asks', () => {
  it('routes', () => {
    expect(parseLineCommand('ลูกค้าคนไหนตกลงแล้ว')).toMatchObject({ type: 'quote', spec: { focus: 'book' } })
    expect(parseLineCommand('ใครยังคิดอยู่บ้างครับ')).toMatchObject({ type: 'quote', spec: { focus: 'waiting' } })
    expect(parseLineCommand('ตกลงแล้วยังไม่จอง')).toMatchObject({ type: 'quote', spec: { focus: 'book' } })
  })
})

describe('v1.0.1977 name-first quote results', () => {
  it('parses', () => {
    expect(parseQuoteResult('วิภาไม่เอาแล้ว ราคาแพง')).toMatchObject({ act: 'reject', q: 'วิภา', reason: 'ราคาสูงไป', nameFirst: true })
    expect(parseQuoteResult('คุณสมชายตกลงแล้วครับ')).toMatchObject({ act: 'accept', q: 'สมชาย' })
    expect(parseQuoteResult('วิภา ยังคิดอยู่ 7วัน')).toMatchObject({ act: 'think', q: 'วิภา', days: 7 })
    expect(parseQuoteResult('เขาไม่เอาแล้ว')).toBe(null)
    expect(parseQuoteResult('ลูกค้าคนไหนตกลงแล้ว')).toBe(null)
    expect(parseQuoteResult('วิภาไม่เอา')).toBe(null)
  })
  it('LINE routes', () => {
    expect(parseLineCommand('วิภาไม่เอาแล้ว')).toMatchObject({ type: 'quoteresult', act: 'reject', q: 'วิภา' })
    expect(parseLineCommand('ใครยังคิดอยู่บ้าง')).toMatchObject({ type: 'quote' })
    expect(parseLineCommand('ใครยังคิดอยู่')).toMatchObject({ type: 'quote' })
  })
})

describe('v1.0.1982 LINE lost deal closes open quotes', () => {
  it('closes matching open quotes + follow-ups', async () => {
    mock({
      customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0812345678'), stage: S('lead'), assignedTo: S('เอ') }]],
      quotations: [['q1', { customerId: S('c1'), status: S('sent') }], ['q2', { phone: S('081-234-5678'), status: S('draft') }], ['q3', { customerId: S('c1'), status: S('rejected') }], ['q4', { customerId: S('zz'), status: S('sent') }]],
      followups: [['f1', { sourceQuotationId: S('q1'), status: S('pending') }]],
    })
    const r = await say('วิภาซื้อที่อื่นแล้ว')
    expect(r).toContain('เป็นเสียดีลแล้ว')
    expect(r).toContain('ปิดใบเสนอราคาที่ค้างอยู่ให้ด้วย 2 ใบ')
    const patched = calls.filter(c => c.method === 'PATCH').map(c => c.url.split('?')[0].split('/').slice(-2).join('/'))
    expect(patched).toEqual(expect.arrayContaining(['customers/c1', 'quotations/q1', 'quotations/q2', 'followups/f1']))
    expect(patched).not.toContain('quotations/q3')
    const q1 = calls.find(c => c.method === 'PATCH' && c.url.includes('quotations/q1'))
    expect(q1.body.fields.status.stringValue).toBe('rejected')
    expect(q1.body.fields.rejectReason.stringValue).toBe('ไปซื้อที่อื่น/ยี่ห้ออื่น')
  })
})
