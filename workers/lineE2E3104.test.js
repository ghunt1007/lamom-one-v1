// (v1.0.3104) เจ้าของถามคนลาออก/เงินกู้ใน LINE
import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateKeyPairSync, createHmac } from 'node:crypto'
import worker from './daily-report.js'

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
    if (opt.method === 'PATCH' || u.endsWith(':commit')) return ok({})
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
describe('LINE owner HR questions (v1.0.3104)', () => {
  const ym = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7)
  const data = {
    offboarding_staff: [['o1', { name: S('สมศรี ลาออก'), dept: S('บัญชี'), lastDay: S(ym + '-02'), exitType: S('resign') }]],
    staff_loans: [['l1', { staff: S('อนันต์'), status: S('approved'), amount: I(6000), installments: I(6), paidInstallments: I(1) }]],
  }
  it('owner gets resigned + loans; a seller is refused', async () => {
    mock(data)
    expect(await say('ใครลาออกเดือนนี้')).toContain('สมศรี ลาออก (บัญชี)')
    expect(await say('ใครค้างเงินกู้')).toContain('อนันต์ — เหลือ ฿5,000')
    mock({ ...data, line_users: [['SELLER', { name: S('วิภา'), role: S('sales') }]] })
    const r = await say('ใครค้างเงินกู้', 'SELLER')
    expect(r).not.toContain('อนันต์')
  })
  it('owner asks SSO / birthdays / target in LINE (v1.0.3106)', async () => {
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    mock({
      payroll_records: [['p1', { month: S(today.slice(0, 7)), ssf: I(750), deduction: I(450), status: S('paid'), staffName: S('วิภา') }]],
      staff: [['s1', { firstName: S('วิภา') }]],
      staff_pii: [['s1', { birthDate: S('1995-' + today.slice(5, 10)) }]],
      sales_budgets: [['b1', { year: I(+today.slice(0, 4) + 1), units: { arrayValue: { values: Array(12).fill(I(10)) } } }]],
    })
    expect(await say('ประกันสังคมเดือนนี้เท่าไหร่')).toContain('นำส่ง ฿1,500')
    expect(await say('พนักงานวันเกิดเดือนนี้')).toContain('วิภา')
    expect(await say('เป้าปีหน้าเท่าไหร่')).toContain('120 คัน')
  })
})
