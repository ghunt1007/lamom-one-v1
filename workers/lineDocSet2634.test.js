// (v1.0.2634) เลือกหลายรูปส่งพร้อมกันใน LINE (imageSet) → อ่านรวมเป็นเอกสารเดียว ตอบครั้งเดียว
import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateKeyPairSync, createHmac } from 'node:crypto'
import worker from './daily-report.js'
import { imageSetOf, imageSetIds, geminiDocBody } from './lineDoc.js'

describe('imageSet helpers', () => {
  it('imageSetOf', () => {
    expect(imageSetOf({ type: 'image', imageSet: { id: 's1', index: 2, total: 3 } })).toEqual({ id: 's1', index: 2, total: 3 })
    expect(imageSetOf({ type: 'image' })).toBeNull()
    expect(imageSetOf({ type: 'image', imageSet: { id: 's1', index: 1, total: 9 } })).toBeNull() // เกิน 6 รูป อ่านทีละรูปเหมือนเดิม
    expect(imageSetOf({ type: 'file', imageSet: { id: 's1', index: 1, total: 2 } })).toBeNull()
  })
  it('imageSetIds in page order', () => { expect(imageSetIds({ m2: 'b', m1: 'a', m3: 'c' }, 3)).toEqual(['a', 'b', 'c']) })
  it('geminiDocBody inlines', () => {
    const b = geminiDocBody('p', { inlines: [{ mimeType: 'image/jpeg', data: 'A' }, { mimeType: 'image/jpeg', data: 'B' }] })
    expect(b.contents[0].parts.map(p => p.inlineData?.data || p.text)).toEqual(['A', 'B', 'p'])
  })
})

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const SECRET = 'test-secret'
const env = {
  FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_SECRET: SECRET, LINE_CHANNEL_ACCESS_TOKEN: 'lt', ALLOWED_ORIGIN: 'https://app.test', LINE_TARGET_ID: 'OWNER', GEMINI_API_KEY: 'gk',
  FIRESTORE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'sa@test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
}
let calls, replies, store, aiFn = null
const aiText = JSON.stringify({ category: 'customer_doc', title: 'สัญญาเช่าซื้อ', summary: 'สัญญา 3 หน้า', keyPoints: [], customer: null })
function mock() {
  calls = []; replies = []; store = {}
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const u = String(url), method = opt.method || 'GET', body = opt.body && typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
    calls.push({ url: u, method, body })
    const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.includes('oauth2.googleapis.com/token')) return ok({ access_token: 'tok', expires_in: 3600 })
    if (u.includes('api.line.me/v2/bot/message/reply')) { replies.push(body); return ok({}) }
    if (u.includes('api-data.line.me')) { const id = u.match(/message\/([^/]+)\/content/)[1]; return { ok: true, status: 200, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new TextEncoder().encode('img-' + id).buffer } }
    if (u.includes('api.line.me')) return ok({})
    if (u.includes(':generateContent')) return ok({ candidates: [{ content: { parts: [{ text: aiFn ? aiFn(body.contents[0].parts.at(-1).text) : aiText }] } }] })
    const m = u.match(/\/documents\/line_doc_sets(?:\/([^?]+))?(?:\?(.*))?$/)
    if (m) {
      if (method === 'PATCH') { const id = decodeURIComponent(m[1]); store[id] = { ...(store[id] || {}), ...body.fields }; return ok({}) }
      if (method === 'GET') { const id = decodeURIComponent(m[1]); return store[id] ? ok({ fields: store[id] }) : { ok: false, status: 404, json: async () => ({}) } }
      if (method === 'POST') { const id = decodeURIComponent(new URLSearchParams(m[2]).get('documentId')); if (store[id]) return { ok: false, status: 409, json: async () => ({}) }; store[id] = body.fields; return ok({}) }
    }
    if (u.endsWith(':runQuery')) return ok([])
    if (method === 'POST' && /\/documents\/[a-z_]+$/.test(u)) { const col = u.split('/').pop(); return ok({ name: `projects/p/databases/(default)/documents/${col}/NEW_${col}` }) }
    if (method === 'PATCH' || u.endsWith(':commit')) return ok({})
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
  }))
}
async function sendMany(messages) {
  const raw = JSON.stringify({ events: messages.map((message, i) => ({ type: 'message', replyToken: 'r' + i, source: { type: 'user', userId: 'OWNER' }, message })) })
  const sig = createHmac('sha256', SECRET).update(raw).digest('base64')
  const res = await worker.fetch(new Request('https://w.test/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': sig, 'Content-Type': 'application/json' }, body: raw }), env)
  expect(res.status).toBe(200)
}
afterEach(() => { vi.unstubAllGlobals(); aiFn = null })

describe('LINE imageSet → one read (v1.0.2634)', () => {
  it('3 photos in one webhook → one AI call with 3 pages, one reply', async () => {
    mock()
    await sendMany([1, 2, 3].map(i => ({ type: 'image', id: 'p' + i, imageSet: { id: 'SET', index: i, total: 3 } })))
    const g = calls.filter(c => c.url.includes(':generateContent'))
    expect(g.length).toBe(1)
    const parts = g[0].body.contents[0].parts
    expect(parts.filter(p => p.inlineData).length).toBe(3)
    expect(parts.at(-1).text).toContain('มี 3 รูป เรียงตามลำดับ')
    expect(replies.length).toBe(1)
    expect(replies[0].replyToken).toBe('r2')
    expect(replies[0].messages[0].text).toContain('รวม 3 หน้า')
  })
  it('photos arriving in separate webhooks out of order → still one read', async () => {
    mock()
    await sendMany([{ type: 'image', id: 'p3', imageSet: { id: 'S2', index: 3, total: 3 } }]) // last index first: waits, then reads what it has
    // the set completes later → lock already taken, no second read
    await sendMany([{ type: 'image', id: 'p1', imageSet: { id: 'S2', index: 1, total: 3 } }])
    await sendMany([{ type: 'image', id: 'p2', imageSet: { id: 'S2', index: 2, total: 3 } }])
    expect(calls.filter(c => c.url.includes(':generateContent')).length).toBe(1)
    expect(replies.length).toBe(1)
  }, 15000)
  // (v1.0.2863) 3 รูปเป็นคนละเอกสาร → อ่านแยกทีละฉบับ ตอบครั้งเดียว มีปุ่มบันทึกทั้งหมด
  it('photos of different documents → each read separately, one reply', async () => {
    mock()
    aiFn = q => /เฉพาะฉบับนี้เท่านั้น/.test(q)
      ? JSON.stringify({ category: 'campaign', title: 'โปรปีใหม่', summary: 'ลด 30,000', programs: [{ type: 'brand', title: 'โปรปีใหม่', amount: 30000, dateFrom: '2026-12-01', dateTo: '2027-01-31' }] })
      : JSON.stringify({ category: 'knowledge', title: 'ประกาศวันหยุด', summary: 'หยุด 1/1', memory: 'หยุด 1 มกราคม', others: [{ category: 'campaign', title: 'โปรปีใหม่', pages: '2' }] })
    await sendMany([1, 2].map(i => ({ type: 'image', id: 'q' + i, imageSet: { id: 'S3', index: i, total: 2 } })))
    expect(calls.filter(c => c.url.includes(':generateContent')).length).toBe(2)
    expect(calls.filter(c => c.url.includes('api-data.line.me')).length).toBe(2)
    expect(replies.length).toBe(1)
    const m = replies[0].messages
    expect(m[0].text).toContain('📚 ไฟล์นี้มี 2 เอกสาร'); expect(m[0].text).toContain('ประกาศวันหยุด'); expect(m[1].text).toContain('โปรปีใหม่')
    const q = m.at(-1).quickReply.items.map(x => x.action)
    expect(q[0].label).toBe('✅ บันทึกทั้งหมด'); expect(q[0].text).toMatch(/^บันทึกเอกสาร [a-z2-9]{5} [a-z2-9]{5}$/)
    expect(new Set(calls.filter(c => c.method === 'POST' && /documents\/ai_documents/.test(c.url)).map(c => c.body.fields.hash.stringValue)).size).toBe(2)
  })
})
