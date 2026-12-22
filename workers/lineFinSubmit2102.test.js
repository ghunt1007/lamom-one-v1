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
    { const k = u.split('/documents/')[1]; if (!opt.method && data.__docs && k in data.__docs) return ok({ fields: data.__docs[k] }) }
    if (opt.method === 'PATCH' || opt.method === 'POST' || u.endsWith(':commit')) return ok({})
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

const A = vals => ({ arrayValue: { values: vals.map(S) } })
describe('LINE ส่งไฟแนนซ์แล้ว → draft becomes submitted (v1.0.2102)', () => {
  const data = {
    customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), occupation: S('พนักงานบริษัทเอกชน') }], ['C2', { firstName: S('มานี'), lastName: S('ใจดี'), phone: S('0800000002'), assignedTo: S('บี') }]],
    finance_applications: [['F1', { customerId: S('C1'), custName: S('วิภา ทดสอบ'), status: S('draft'), documents: A(['บัตรประชาชน']), occupation: S('พนักงานบริษัทเอกชน'), bank: S('ธนาคารทดสอบ'), submittedDate: S('2026-12-10') }]],
  }
  for (const text of ['วิภาส่งไฟแนนซ์แล้ว', 'ส่งแบงก์วิภาแล้ว', 'ยื่นไฟแนนซ์ของวิภาแล้ว']) {
    it(text, async () => {
      mock(data)
      const r = await say(text)
      const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/finance_applications/F1'))
      expect(p?.body.fields.status.stringValue).toBe('submitted')
      expect(r).toContain('ส่งแล้ว รอผล')
      expect(r).toContain('ยังขาด')
    })
  }
  it('no application → hint to create', async () => {
    mock(data)
    const r = await say('มานีส่งไฟแนนซ์แล้ว')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('finance_applications'))).toBe(false)
    expect(r).toContain('ยื่นไฟแนนซ์ มานี')
  })
  it('already submitted → no patch', async () => {
    mock({ ...data, finance_applications: [['F1', { customerId: S('C1'), custName: S('วิภา ทดสอบ'), status: S('submitted') }]] })
    await say('วิภาส่งไฟแนนซ์แล้ว')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('finance_applications'))).toBe(false)
  })
})

describe('LINE ไฟแนนซ์ผ่าน/ไม่ผ่าน → customer message bubble (v1.0.2104)', () => {
  const data = {
    customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี') }]],
    finance_applications: [['F1', { customerId: S('C1'), custName: S('วิภา ทดสอบ'), status: S('submitted'), bank: S('ธนาคารทดสอบ'), loanAmount: I(1000000), monthlyPayment: I(19000), tenure: I(60), vehicle: S('DEEPAL S07') }]],
  }
  it('ผ่าน', async () => {
    mock(data)
    const r = await say('วิภาไฟแนนซ์ผ่านแล้ว')
    expect(r).toContain('อัปเดตใบยื่นไฟแนนซ์')
    expect(r).toContain('สวัสดีครับคุณวิภา 🎉 ข่าวดีครับ ไฟแนนซ์ ธนาคารทดสอบ อนุมัติแล้วครับ')
    expect(r).toContain('ค่างวด ฿19,000/เดือน × 60 งวด')
  })
  it('ไม่ผ่าน', async () => {
    mock(data)
    const r = await say('วิภาไฟแนนซ์ไม่ผ่าน ติดบูโร')
    expect(r).toContain('รอบนี้ยังไม่ผ่านครับ')
  })
})

import { finWaitMorningLines } from './daily-report.js'
describe('finWaitMorningLines (v1.0.2105)', () => {
  it('lists waiting > 5 days, longest first', () => {
    const apps = [
      { custName: 'คุณวิภา ทดสอบ', status: 'submitted', bank: 'KBank', submittedDate: '2026-12-01' },
      { custName: 'มานี', status: 'pending', submittedDate: '2026-12-05' },
      { custName: 'ใหม่', status: 'submitted', submittedDate: '2026-12-10' },
      { custName: 'ผ่าน', status: 'approved', submittedDate: '2026-11-01' },
    ]
    const l = finWaitMorningLines(apps, '2026-12-12')
    expect(l[0]).toBe('⏳ ไฟแนนซ์รอผลเกิน 5 วัน 2 ราย — โทรตามแบงก์')
    expect(l[1]).toBe('  • วิภา (KBank) · 11 วัน')
    expect(l[2]).toBe('  • มานี · 7 วัน')
    expect(finWaitMorningLines([], '2026-12-12')).toEqual([])
  })
})

describe('docs complete → next-step hint (v1.0.2108)', () => {
  it('draft → send hint', async () => {
    mock({
      customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี') }]],
      finance_applications: [['F1', { customerId: S('C1'), custName: S('วิภา ทดสอบ'), status: S('draft'), documents: A([]) }]],
    })
    const r = await say('เอกสารวิภาครบแล้ว')
    expect(r).toContain('วิภาส่งไฟแนนซ์แล้ว')
  })
})

describe('LINE ไฟแนนซ์ includes in-app applications (v1.0.2118)', () => {
  it('owner sees summary', async () => {
    mock({ bookings: [], finance_applications: [['F1', { customerId: S('C1'), custName: S('วิภา ทดสอบ'), status: S('submitted'), bank: S('ttb'), submittedDate: S('2026-12-01'), documents: A([]) }], ['F2', { custName: S('มานี'), status: S('draft') }]] })
    const r = await say('ใครยื่นไฟแนนซ์บ้าง')
    expect(r).toContain('📋 ใบยื่นไฟแนนซ์ในแอป: ร่าง 1 · รอผล 1')
    expect(r).toContain('• วิภา · ttb · รอผล')
  })
})
