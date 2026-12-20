import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateKeyPairSync, createHmac } from 'node:crypto'
import worker from './daily-report.js'

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const SECRET = 'test-secret'
const env = {
  FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_SECRET: SECRET, LINE_CHANNEL_ACCESS_TOKEN: 'lt', ALLOWED_ORIGIN: 'https://app.test', LINE_TARGET_ID: 'OWNER',
  FIRESTORE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'sa@test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
}
const S = v => ({ stringValue: String(v) })
const doc = (col, id, fields) => ({ document: { name: `projects/p/databases/(default)/documents/${col}/${id}`, fields } })
let replies
function mock(data) {
  replies = []
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const u = String(url), body = opt.body && typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
    const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.includes('oauth2.googleapis.com/token')) return ok({ access_token: 'tok', expires_in: 3600 })
    if (u.includes('api.line.me/v2/bot/message/reply')) { replies.push(body.messages.map(m => m.text).join('\n')); return ok({}) }
    if (u.includes('api.line.me')) return ok({ totalUsage: 0, value: 1000 })
    if (opt.method === 'PATCH') return ok({})
    if (u.endsWith(':runQuery')) { const col = body.structuredQuery.from[0].collectionId; return ok((data[col] || []).map(([id, f]) => doc(col, id, f))) }
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
  }))
}
async function say(text, userId = 'OWNER') {
  const raw = JSON.stringify({ events: [{ type: 'message', replyToken: 'r', source: { type: 'user', userId }, message: { type: 'text', text } }] })
  const sig = createHmac('sha256', SECRET).update(raw).digest('base64')
  await worker.fetch(new Request('https://w.test/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': sig, 'Content-Type': 'application/json' }, body: raw }), env)
  return replies.at(-1) || ''
}
afterEach(() => vi.unstubAllGlobals())

describe('LINE มาแล้ว → hint to quote when none (v1.0.2493)', () => {
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
  const appt = ['ap1', { custName: S('วิภา ทดสอบ'), phone: S('0811111111'), date: S(today), time: S('10:30'), status: S('scheduled'), interestedIn: S('S07'), salesperson: S('เอ') }]
  const cust = ['c1', { firstName: S('วิภา'), phone: S('0811111111'), firstContactAt: S('2026-12-01') }]
  it('no quote → shows the quote command', async () => {
    mock({ appointments: [appt], customers: [cust], quotations: [] })
    const r = await say('มาแล้ว วิภา')
    expect(r).toContain('มาถึงโชว์รูม')
    expect(r).toContain('📄 ยังไม่มีใบเสนอราคา — พิมพ์: ออกใบเสนอ วิภา S07')
  })
  it('has a quote → no hint', async () => {
    mock({ appointments: [appt], customers: [cust], quotations: [['q1', { customerId: S('c1'), createdDate: S(today), status: S('sent') }]] })
    const r = await say('มาแล้ว วิภา')
    expect(r).toContain('มาถึงโชว์รูม')
    expect(r).not.toContain('ยังไม่มีใบเสนอราคา')
  })
})

describe('LINE มาแล้ว (test drive) → prep quote hint (v1.0.2494)', () => {
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
  const td = ['t1', { customerName: S('มานี ใจดี'), phone: S('0822222222'), date: S(today), time: S('11:00'), status: S('scheduled'), model: S('S05'), staff: S('เอ') }]
  it('no quote → hint', async () => {
    mock({ appointments: [], test_drives: [td], quotations: [] })
    const r = await say('มาแล้ว มานี')
    expect(r).toContain('กำลังทดลองขับ S05')
    expect(r).toContain('📄 ระหว่างขับ เตรียมใบเสนอไว้เลย: ออกใบเสนอ มานี S05')
  })
  it('has quote → no hint', async () => {
    mock({ appointments: [], test_drives: [td], quotations: [['q', { phone: S('082-222-2222'), createdDate: S(today), status: S('draft') }]] })
    const r = await say('มาแล้ว มานี')
    expect(r).toContain('กำลังทดลองขับ')
    expect(r).not.toContain('เตรียมใบเสนอ')
  })
})
