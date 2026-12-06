import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateKeyPairSync, createHmac } from 'node:crypto'
import worker, { parseLineCommand } from './daily-report.js'
import { parseQuoteResult } from '../src/utils/quoteResultCmd.js'

describe('ใบเสนอ <ชื่อ> ข้อความ (v1.0.1924)', () => {
  it('parses', () => {
    expect(parseQuoteResult('ใบเสนอ วิภา ข้อความ')).toMatchObject({ act: 'show', q: 'วิภา' })
    expect(parseQuoteResult('ใบเสนอราคา คุณวิภา ส่งใหม่')).toMatchObject({ act: 'show', q: 'วิภา' })
    expect(parseLineCommand('ใบเสนอ วิภา ขอข้อความ')).toMatchObject({ type: 'quoteresult', act: 'show' })
  })
})

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const SECRET = 'test-secret'
const env = {
  FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_SECRET: SECRET, LINE_CHANNEL_ACCESS_TOKEN: 'lt', ALLOWED_ORIGIN: 'https://app.test', LINE_TARGET_ID: 'OWNER',
  FIRESTORE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'sa@test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
}
const S = v => ({ stringValue: v }), I = v => ({ integerValue: String(v) })
let calls, replies
function mock(quotes) {
  calls = []; replies = []
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const u = String(url), body = opt.body && typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
    calls.push({ url: u, method: opt.method, body })
    const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.includes('/line_sales_targets/SELLER')) return ok({ fields: { name: S('เอ') } })
    if (u.includes('oauth2.googleapis.com/token')) return ok({ access_token: 'tok', expires_in: 3600 })
    if (u.includes('api.line.me/v2/bot/message/reply')) { replies.push(body.messages.map(m => m.text).join('\n')); return ok({}) }
    if (u.includes('api.line.me')) return ok({ totalUsage: 0, value: 1000 })
    if (u.endsWith(':runQuery')) { const col = body.structuredQuery.from[0].collectionId; return ok((col === 'quotations' ? quotes : []).map(([id, f]) => ({ document: { name: `projects/p/databases/(default)/documents/${col}/${id}`, fields: f } }))) }
    if (opt.method === 'PATCH' || opt.method === 'POST') return ok({})
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
  }))
}
async function say(text, userId = 'SELLER') {
  const raw = JSON.stringify({ events: [{ type: 'message', replyToken: 'r', source: { type: 'user', userId }, message: { type: 'text', text } }] })
  const sig = createHmac('sha256', SECRET).update(raw).digest('base64')
  const res = await worker.fetch(new Request('https://w.test/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': sig, 'Content-Type': 'application/json' }, body: raw }), env)
  expect(res.status).toBe(200)
  return replies.at(-1) || ''
}
afterEach(() => vi.unstubAllGlobals())

describe('LINE ใบเสนอ ข้อความ', () => {
  it('replies with the customer text, changes nothing', async () => {
    mock([['q1', { customerName: S('วิภา ทดสอบ'), status: S('sent'), salesperson: S('เอ'), vehicleLabel: S('DEEPAL S07'), basePrice: I(1000000), regFee: I(2900), discount: I(20000), finalPrice: I(982900), createdDate: S('2026-12-01'), validUntil: S('2026-12-31') }]])
    const r = await say('ใบเสนอ วิภา ข้อความ')
    expect(r).toContain('เรียนคุณวิภา ใบเสนอราคา')
    expect(r).toContain('รวมสุทธิ 982,900 บาท')
    expect(r).toContain('https://app.test/crm/quotation?open=q1')
    expect(calls.some(c => c.method === 'PATCH' || (c.method === 'POST' && c.url.includes('/documents/')))).toBe(false)
  })
})
