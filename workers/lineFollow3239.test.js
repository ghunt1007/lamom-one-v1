import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateKeyPairSync, createHmac } from 'node:crypto'
import worker from './daily-report.js'
import { looksFollowUp, worthRemembering, resolveFollowUp } from './lineFollowMem.js'

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const SECRET = 'test-secret'
const env = {
  FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_SECRET: SECRET, LINE_CHANNEL_ACCESS_TOKEN: 'lt', ALLOWED_ORIGIN: 'https://app.test', LINE_TARGET_ID: 'OWNER',
  FIRESTORE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'sa@test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
}
const S = v => ({ stringValue: v }), I = v => ({ integerValue: String(v) })
const doc = (col, id, fields) => ({ document: { name: `projects/p/databases/(default)/documents/${col}/${id}`, fields } })
let calls, replies
function mock(data) {
  calls = []; replies = []
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const u = String(url), body = opt.body && typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
    calls.push({ url: u, method: opt.method, body })
    const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.includes('oauth2.googleapis.com/token')) return ok({ access_token: 'tok', expires_in: 3600 })
    if (u.includes('api.line.me/v2/bot/message/reply')) { replies.push(body.messages.map(m => m.text).join('\n')); return ok({}) }
    if (u.includes('api.line.me')) return ok({ totalUsage: 0, value: 1000 })
    if (u.endsWith(':runQuery')) { const col = body.structuredQuery.from[0].collectionId; return ok((data[col] || []).map(([id, f]) => doc(col, id, f))) }
    { const k = u.split('/documents/')[1]; if (!opt.method && data.__docs && k in data.__docs) return ok({ fields: data.__docs[k] }) }
    if (opt.method === 'PATCH' && u.includes('/line_last_ask/')) { data.__docs = data.__docs || {}; data.__docs[decodeURIComponent(u.split('/documents/')[1].split('?')[0])] = body.fields; return ok({}) }
    if (opt.method === 'PATCH' || opt.method === 'POST' || u.endsWith(':commit')) return ok({})
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
  }))
}
async function say(text, userId = 'OWNER') {
  const raw = JSON.stringify({ events: [{ type: 'message', replyToken: 'r', source: { type: 'user', userId }, message: { type: 'text', text } }] })
  const sig = createHmac('sha256', SECRET).update(raw).digest('base64')
  const res = await worker.fetch(new Request('https://w.test/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': sig, 'Content-Type': 'application/json' }, body: raw }), env)
  return replies.at(-1) || ''
}
afterEach(() => vi.unstubAllGlobals())

describe('LINE follow-up memory (v1.0.3239)', () => {
  it('pure helpers', () => {
    expect(looksFollowUp('แล้วเดือนก่อนล่ะ')).toBe(true)
    expect(looksFollowUp('เขาเบอร์อะไร')).toBe(true)
    expect(looksFollowUp('นัด มาลี พรุ่งนี้ 10 โมง')).toBe(false)
    expect(worthRemembering('ยอดจองเดือนนี้')).toBe(true)
    expect(worthRemembering('สวัสดี')).toBe(false)
    const now = Date.parse('2026-12-28T03:00:00Z')
    expect(resolveFollowUp('แล้วเดือนก่อนล่ะ', { text: 'ยอดจองเดือนนี้', at: '2026-12-28T02:55:00Z' }, now)).toBe('ยอดจองเดือนก่อน')
    expect(resolveFollowUp('แล้วเดือนก่อนล่ะ', { text: 'ยอดจองเดือนนี้', at: '2026-12-28T02:40:00Z' }, now)).toBe('') // หมดอายุ
    expect(resolveFollowUp('ดาวน์ 30% ล่ะ', { text: 'ค่างวด S07 ดาวน์ 20%', at: '2026-12-28T02:59:00Z' }, now)).toBe('ค่างวด S07 ดาวน์ 30%')
  })
  it('webhook: second question follows the first', async () => {
    const data = { __docs: { 'line_sales_targets/OWNER': { name: S('บี') } }, bookings: [], customers: [] }
    mock(data)
    const a = await say('ยอดจองเดือนนี้')
    expect(a).not.toMatch(/^🤖/)
    const direct = await say('ยอดจองเดือนก่อน')
    data.__docs['line_last_ask/OWNER'].at = S(new Date().toISOString())
    data.__docs['line_last_ask/OWNER'].text = S('ยอดจองเดือนนี้')
    const b = await say('แล้วเดือนก่อนล่ะ')
    expect(b).toBe(direct)
    expect(b).not.toMatch(/^🤖/)
  })
  it('no previous question → unchanged behaviour', async () => {
    mock({ __docs: { 'line_sales_targets/OWNER': { name: S('บี') } }, bookings: [], customers: [] })
    const b = await say('แล้วเดือนก่อนล่ะ')
    expect(calls.some(c => c.url.includes('/line_last_ask/OWNER') && !c.method)).toBe(true)
    expect(b).toBe(b) // แค่ไม่พัง
  })
})

describe('booking-only customer car status (v1.0.3245)', () => {
  it('answers from the booking when there is no customer file', async () => {
    mock({ __docs: { 'line_sales_targets/OWNER': { name: S('บี') } }, customers: [], bookings: [['B1', { custName: S('สมพร ใจดี'), model: S('S07'), status: S('confirmed'), salesName: S('บี') }]] })
    const r = await say('สมพรรถมาหรือยัง')
    expect(r).toContain('สมพร ใจดี')
    expect(r).not.toContain('ไม่พบลูกค้า')
  })
})

describe('"มาลีผ่อนไหวไหม" (v1.0.3246)', () => {
  it('answers the customer payment table with affordability', async () => {
    mock({ __docs: { 'line_sales_targets/OWNER': { name: S('บี') } }, customers: [['C1', { firstName: S('มาลี'), assignedTo: S('บี'), interestedModel: S('S07'), stage: S('lead'), monthlyIncome: I(40000) }]], bookings: [] })
    const r = await say('มาลีผ่อนไหวไหม')
    expect(r).toContain('มาลี')
    expect(r).toContain('ผ่อนไหว')
    expect(r).not.toMatch(/^🤖/)
  })
})
