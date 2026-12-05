// (v1.0.1793) ทดสอบคำสั่ง LINE ใหม่ของรอบนี้แบบครบวงจร: webhook จริง (ลายเซ็น LINE + token Firestore จำลอง) → คำตอบที่ส่งกลับ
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
const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
const ago = d => new Date(Date.parse(today) - d * 864e5).toISOString().slice(0, 10)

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
    if (u.includes('/line_sales_targets/SELLER')) return ok({ fields: { name: S('เอ') } })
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

describe('LINE webhook end-to-end (รอบ 05–06/12)', () => {
  const data = {
    price_negotiations: [['Ab12cZZ', { customer: S('สมชาย'), model: S('S07'), discount: I(30000), discPct: { doubleValue: 3.3 }, status: S('pending'), sales: S('เอ'), date: S(ago(1)) }]],
    leave_requests: [['Qw9erXX', { staff: S('บี'), type: S('sick'), from: S(today), to: S(today), days: I(1), status: S('pending') }]],
    vehicles: [['v1', { status: S('available'), model: S('S07'), color: S('ขาว'), arrivedAt: S(ago(120)) }]],
    bookings: [['b1', { bookingNo: S('BK1000'), custName: S('สมชาย ใจดี'), model: S('S07'), salesName: S('เอ'), status: S('จองรอไฟแนนซ์'), bookingDate: S(ago(10)), ccUrgent: { booleanValue: true } }]],
  }
  it('รออนุมัติ (เจ้าของ) แสดงทุกเรื่องพร้อมรหัส', async () => {
    mock(data)
    const r = await say('รออนุมัติ')
    expect(r).toContain('📥 รออนุมัติ 2 รายการ')
    expect(r).toContain('อนุมัติ ab12c')
    expect(r).toContain('อนุมัติ qw9er')
  })
  it('อนุมัติส่วนลดจาก LINE → PATCH + แจ้งเซลส์', async () => {
    mock(data)
    const r = await say('อนุมัติ ab12c')
    expect(r).toMatch(/^✅ อนุมัติส่วนลด สมชาย ฿30,000/)
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/price_negotiations/Ab12cZZ'))
    expect(p.body.fields.status.stringValue).toBe('approved')
  })
  it('ไม่อนุมัติใบลาจาก LINE', async () => {
    mock(data)
    expect(await say('ไม่อนุมัติ qw9er')).toMatch(/^❌ ไม่อนุมัติการลาของ บี/)
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/leave_requests/Qw9erXX'))).toBe(true)
  })
  it('คนอื่นพิมพ์อนุมัติไม่ได้', async () => {
    mock(data)
    await say('อนุมัติ ab12c', 'SELLER')
    expect(calls.some(c => c.method === 'PATCH')).toBe(false)
  })
  it('เซลส์: ส่วนลดที่ขอไปอนุมัติยัง / งานด่วน / รถค้างสต็อก', async () => {
    mock(data)
    expect(await say('ส่วนลดที่ขอไปอนุมัติยัง', 'SELLER')).toContain('💰 ส่วนลดที่คุณขอ 30 วัน: 1 รายการ · รออนุมัติ 1')
    expect(await say('มีงานด่วนไหม', 'SELLER')).toContain('🔥 BK1000 สมชาย')
    expect(await say('รถคันไหนจอดนานสุด', 'SELLER')).toContain('120 วัน')
  })
})

import { buildReport } from './daily-report.js'
import { approvalCounts } from '../src/utils/approvals.js'
describe('v1.0.1793 รายงาน 18:00 มีบรรทัดรออนุมัติ', () => {
  it('line', () => {
    const r = buildReport({ bookings: [], customers: [], followups: [], testDrives: [], approvals: approvalCounts({ discount: [{ status: 'pending' }] }) }, { today: '2026-12-06', time: '18:00' })
    expect(JSON.stringify(r)).toContain('📥 ยังรออนุมัติ 1: 💰 ส่วนลด 1')
  })
})

describe('v1.0.1795 LINE ประกาศ', () => {
  it('เจ้าของประกาศถึงทุกคน → แจ้งในแอป + LINE', async () => {
    mock({ users: [['u1', { role: S('sales'), displayName: S('เอ') }], ['u2', { role: S('finance'), displayName: S('บี') }]], line_sales_targets: [['L1', { name: S('เอ'), userId: S('L1') }]] })
    const r = await say('ประกาศ ประชุม 10 โมง')
    expect(r).toMatch(/^📢 ส่งประกาศถึงทุกคนแล้ว — ในแอป 2 คน · LINE 1 คน/)
    expect(calls.some(c => c.url.includes('/message/push') && c.body.to === 'L1')).toBe(true)
  })
  it('เซลส์ประกาศไม่ได้', async () => {
    mock({ users: [['u1', { role: S('sales'), displayName: S('เอ') }]] })
    expect(await say('ประกาศ หยุดงาน', 'SELLER')).toBe('🔒 ประกาศได้เฉพาะเจ้าของและผู้จัดการ')
  })
})
