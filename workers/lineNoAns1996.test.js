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


describe('LINE no-answer + timed follow-up (v1.0.1996)', () => {
  const data = {
    customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี') }]],
    followups: [],
  }
  it('วิภาไม่รับสาย → comm_logs + follow-up tomorrow', async () => {
    mock(data)
    const r = await say('วิภาไม่รับสาย')
    expect(r).toContain('ไม่ติดแล้ว')
    expect(r).toContain('นัดโทรใหม่พรุ่งนี้')
    const log = calls.find(c => c.method === 'POST' && c.url.endsWith('/comm_logs'))
    expect(log.body.fields.customerId.stringValue).toBe('C1')
    expect(log.body.fields.note.stringValue).toMatch(/ไม่รับสาย/)
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/followups'))).toBe(true)
  })
  it('existing pending follow-up → no new one', async () => {
    mock({ ...data, followups: [['F1', { customerId: S('C1'), status: S('pending'), dueDate: S('2026-12-20') }]] })
    const r = await say('โทรหาวิภาไม่ติด')
    expect(r).toContain('มีนัดติดตามอยู่แล้ว')
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/followups'))).toBe(false)
  })
  it('นัด วิภา พรุ่งนี้ บ่าย 2 → follow-up with time', async () => {
    mock(data)
    const r = await say('นัด วิภา พรุ่งนี้ บ่าย 2')
    expect(r).toContain('เวลา 14:00 น.')
    const f = calls.find(c => c.method === 'POST' && c.url.endsWith('/followups'))
    expect(f.body.fields.time.stringValue).toBe('14:00')
  })
})

describe('LINE interest (v1.0.1997)', () => {
  const data = { customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('S05') }]] }
  it('วิภาสนใจ S07 → PATCH interestedModel + note', async () => {
    mock(data)
    const r = await say('วิภาสนใจ S07')
    expect(r).toMatch(/สนใจ .*S07/)
    expect(r).toContain('เดิม S05')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/customers/C1'))
    expect(p.url).toContain('updateMask.fieldPaths=interestedModel')
    expect(p.body.fields.interestedModel.stringValue).toMatch(/S07/)
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/customer_notes'))).toBe(true)
  })
  it('unknown model → hint, no write', async () => {
    mock(data)
    expect(await say('วิภาสนใจ ZZZ999')).toContain('ไม่พบรุ่น')
    expect(calls.some(c => c.method === 'PATCH')).toBe(false)
  })
})

import { parseQuoteResult } from '../src/utils/quoteResultCmd.js'
describe('LINE "วิภาจองแล้ว" (v1.0.1998)', () => {
  it('parses as accept + booked', () => {
    expect(parseQuoteResult('วิภาจองแล้ว')).toMatchObject({ act: 'accept', q: 'วิภา', booked: true })
    expect(parseQuoteResult('วิภาโอนเงินจองแล้ว')).toMatchObject({ act: 'accept', q: 'วิภา', booked: true })
    expect(parseQuoteResult('สมชายตกลงแล้ว')).toMatchObject({ act: 'accept', q: 'สมชาย' })
    expect(parseQuoteResult('สมชายตกลงแล้ว').booked).toBeUndefined()
  })
  it('no quote → Sheet hint', async () => {
    mock({ customers: [], quotations: [] })
    expect(await say('วิภาจองแล้ว')).toContain('Google Sheet')
  })
})

describe('LINE move follow-up (v1.0.2005)', () => {
  it('เลื่อนวิภาไปเสาร์นี้ บ่าย 2 → PATCH followups dueDate+time', async () => {
    mock({ test_drives: [], appointments: [], followups: [['F1', { customerId: S('C1'), customerName: S('วิภา ทดสอบ'), status: S('pending'), dueDate: S('2026-12-07'), salesperson: S('บี') }]] })
    const r = await say('เลื่อนวิภาไปเสาร์นี้ บ่าย 2')
    expect(r).toContain('เลื่อนนัดติดตามแล้ว')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/followups/F1'))
    expect(p.body.fields.time.stringValue).toBe('14:00')
    expect(p.body.fields.dueDate.stringValue).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
  it('nothing found → not found reply', async () => {
    mock({ test_drives: [], appointments: [], followups: [] })
    expect(await say('เลื่อนนัด วิภา พรุ่งนี้')).toContain('ไม่พบนัด')
  })
})

describe('LINE bare customer name (v1.0.2006)', () => {
  const data = { customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), stage: S('lead') }]], followups: [] }
  it('วิภา → customer card', async () => {
    mock(data)
    const r = await say('วิภา')
    expect(r).toContain('วิภา ทดสอบ')
    expect(r).toContain('พิมพ์ต่อได้')
  })
  it('unknown word → normal unknown reply', async () => {
    mock(data)
    const r = await say('มานะ')
    expect(r).not.toContain('พิมพ์ต่อได้')
  })
})

describe('LINE team brief (v1.0.2017)', () => {
  it('owner gets team summary', async () => {
    mock({ customers: [['C1', { assignedTo: S('บี'), stage: S('lead'), temperature: S('hot') }]], followups: [] })
    const r = await say('ทีมวันนี้เป็นไง')
    expect(r).toContain('งานติดตามของทีมวันนี้')
    expect(r).toContain('บี')
  })
})

describe('LINE discount without model + ไม่สนใจ (v1.0.2020)', () => {
  const base = { __docs: { 'line_sales_targets/OWNER': { name: S('บี') } }, users: [], staff: [] }
  it('วิภาขอส่วนลด 10000 → uses interestedModel', async () => {
    mock({ ...base, customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('S07') }]] })
    await say('วิภาขอส่วนลด 10000')
    const p = calls.find(c => c.method === 'POST' && c.url.includes('/price_negotiations'))
    expect(p).toBeTruthy()
    expect(p.body.fields.model.stringValue).toMatch(/S07/)
    expect(p.body.fields.customerId.stringValue).toBe('C1')
  })
  it('(v1.0.2900) รุ่นย่อย: พิมพ์เอง / ที่ลูกค้าสนใจ → ราคารุ่นนั้น', async () => {
    const c = { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('S05'), interestedVariant: S('S05 BEV MAX') }
    for (const t of ['ขอส่วนลด วิภา S05 max 20000', 'วิภาขอส่วนลด 20000']) {
      mock({ ...base, customers: [['C1', c]] })
      await say(t)
      const p = calls.filter(x => x.method === 'POST' && x.url.includes('/price_negotiations')).pop()
      expect(p.body.fields.model.stringValue).toBe('S05 BEV MAX')
      expect(Number(p.body.fields.listPrice.integerValue ?? p.body.fields.listPrice.doubleValue)).toBe(899000)
    }
  })
  it('no model known → hint, no write', async () => {
    mock({ ...base, customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), assignedTo: S('บี') }]] })
    expect(await say('ขอส่วนลด วิภา 10000')).toContain('สนใจรุ่นไหน')
    expect(calls.some(c => c.url.includes('/price_negotiations'))).toBe(false)
  })
})

describe('LINE customer card phrasing (v1.0.2021)', () => {
  const data = { customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), stage: S('lead') }]], followups: [] }
  for (const t of ['วิภาอยู่ขั้นไหน', 'สรุปลูกค้าวิภา', 'วิภาเป็นไงบ้าง', 'ลูกค้าวิภา']) it(t, async () => {
    mock(data)
    expect(await say(t)).toContain('วิภา ทดสอบ')
  })
})

describe('LINE pay for customer (v1.0.2022)', () => {
  const base = { __docs: { 'line_sales_targets/OWNER': { name: S('บี') } }, finance_banks: [] }
  it('วิภาผ่อนเท่าไหร่ → pay answer with S07', async () => {
    mock({ ...base, customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), assignedTo: S('บี'), interestedModel: S('S07') }]] })
    const r = await say('วิภาผ่อนเท่าไหร่ ดาวน์ 30%')
    expect(r).toContain('วิภา (สนใจ S07)')
    expect(r).toMatch(/งวด/)
  })
  it('no model → hint', async () => {
    mock({ ...base, customers: [['C1', { firstName: S('วิภา'), assignedTo: S('บี') }]] })
    expect(await say('ค่างวดวิภา')).toContain('สนใจรุ่นไหน')
  })
  it('unknown → not found', async () => {
    mock({ ...base, customers: [] })
    expect(await say('ค่างวดมานะ')).toContain('ไม่พบลูกค้า')
  })
})

describe('LINE call result in one message (v1.0.2024)', () => {
  const cust = [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('S05') }]]
  const base = { __docs: { 'line_sales_targets/OWNER': { name: S('บี') } } }
  it('โทรแล้ว วิภา สนใจ S07 นัดพรุ่งนี้ บ่าย 2 → log + close due + interest + next', async () => {
    mock({ ...base, customers: cust, followups: [['F0', { customerId: S('C1'), status: S('pending'), dueDate: S('2020-01-01') }]] })
    const r = await say('โทรแล้ว วิภา สนใจ S07 นัดพรุ่งนี้ บ่าย 2')
    expect(r).toContain('บันทึกผลโทร วิภา ทดสอบ')
    expect(r).toContain('ปิดนัดติดตามที่ถึงกำหนด 1')
    expect(r).toMatch(/สนใจ .*S07/)
    expect(r).toContain('เวลา 14:00 น.')
    expect(calls.find(c => c.method === 'PATCH' && c.url.includes('/followups/F0')).body.fields.status.stringValue).toBe('done')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/customers/C1') && c.url.includes('interestedModel'))).toBe(true)
    const f = calls.find(c => c.method === 'POST' && c.url.endsWith('/followups'))
    expect(f.body.fields.time.stringValue).toBe('14:00')
    expect(calls.find(c => c.method === 'POST' && c.url.endsWith('/comm_logs')).body.fields.note.stringValue).toContain('สนใจ S07')
  })
  it('วิภาไม่ว่าง โทรใหม่เสาร์นี้ → moves later follow-up', async () => {
    mock({ ...base, customers: cust, followups: [['F9', { customerId: S('C1'), status: S('pending'), dueDate: S('2099-01-01') }]] })
    const r = await say('วิภาไม่ว่าง โทรใหม่เสาร์นี้')
    expect(r).toContain('เลื่อนนัดเดิม')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/followups/F9'))).toBe(true)
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/followups'))).toBe(false)
  })
  it('plain โทรแล้ววิภา → contact only + tip', async () => {
    mock({ ...base, customers: cust, followups: [] })
    const r = await say('โทรแล้ววิภา')
    expect(r).toContain('บันทึกว่าติดต่อ วิภา ทดสอบ')
    expect(calls.find(c => c.url.endsWith('/comm_logs')).body.fields.note.stringValue).toContain('ติดต่อแล้ว')
    expect(r).toContain('ครั้งหน้าพิมพ์ผลต่อท้ายได้')
  })
  it('ทักแล้ว วิภา ส่งรูปให้ → second word is note', async () => {
    mock({ ...base, customers: cust, followups: [] })
    const r = await say('ทักแล้ว วิภา ส่งรูปให้')
    expect(r).toContain('บันทึกผลทัก LINE วิภา ทดสอบ')
    expect(r).toContain('ส่งรูปให้')
  })
})

describe('LINE quote without model (v1.0.2031)', () => {
  const base = { __docs: { 'line_sales_targets/OWNER': { name: S('บี') } }, finance_banks: [], staff: [], price_negotiations: [], quotations: [] }
  it('ออกใบเสนอ วิภา → uses interestedModel', async () => {
    mock({ ...base, customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('S07') }]] })
    const r = await say('ออกใบเสนอ วิภา')
    const q = calls.find(c => c.method === 'POST' && c.url.includes('/quotations'))
    expect(q, r).toBeTruthy()
    expect(JSON.stringify(q.body)).toContain('S07')
  })
  it('no model known → hint', async () => {
    mock({ ...base, customers: [['C1', { firstName: S('วิภา'), assignedTo: S('บี') }]] })
    expect(await say('วิภาขอใบเสนอ')).toContain('สนใจรุ่นไหน')
  })
})

describe('LINE name + story → note (v1.0.2034)', () => {
  const cust = [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี') }]]
  const base = { __docs: { 'line_sales_targets/OWNER': { name: S('บี') } } }
  it('วิภาจะโอนจองพรุ่งนี้ → note + follow-up', async () => {
    mock({ ...base, customers: cust, followups: [] })
    const r = await say('วิภาจะโอนจองพรุ่งนี้')
    expect(r).toContain('จดไว้ที่ วิภา ทดสอบ')
    expect(calls.find(c => c.method === 'POST' && c.url.endsWith('/customer_notes')).body.fields.text.stringValue).toBe('จะโอนจองพรุ่งนี้')
    expect(r).toContain('นัดติดตาม')
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/followups'))).toBe(true)
  })
  it('วิภารอเงินเดือน → note only', async () => {
    mock({ ...base, customers: cust, followups: [] })
    const r = await say('วิภารอเงินเดือน')
    expect(r).toContain('จดไว้ที่')
    expect(calls.some(c => c.url.endsWith('/followups') && c.method === 'POST')).toBe(false)
  })
  it('question / unknown name → no note', async () => {
    mock({ ...base, customers: cust, followups: [] })
    await say('วิภาจะมาไหม')
    await say('มานะจะมาพรุ่งนี้')
    expect(calls.some(c => c.url.endsWith('/customer_notes'))).toBe(false)
  })
})

describe('LINE ไม่สนใจแล้ว without quote → lost (v1.0.2035)', () => {
  it('marks lost', async () => {
    mock({ __docs: { 'line_sales_targets/OWNER': { name: S('บี') } }, quotations: [], customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), assignedTo: S('บี'), stage: S('lead') }]] })
    const r = await say('วิภาไม่สนใจแล้ว ราคาแพง')
    expect(r).toContain('เป็นเสียดีลแล้ว')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/customers/C1'))
    expect(JSON.stringify(p.body)).toContain('ราคาแพง')
  })
})

describe('owner (unregistered) paths (v1.0.2038)', () => {
  const cust = [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('S07'), stage: S('lead') }]]
  for (const [t, want] of [['โทรแล้ว วิภา สนใจ S07 นัดพรุ่งนี้ บ่าย 2', 'บันทึกผลโทร'], ['วิภาผ่อนเท่าไหร่', 'สนใจ S07'], ['วิภาจะโอนจองพรุ่งนี้', 'จดไว้ที่'], ['นัดสัปดาห์นี้', ''], ['วิภาจะมาโชว์รูมพรุ่งนี้ 10 โมง', '']]) {
    it(t, async () => {
      mock({ customers: cust, followups: [], finance_banks: [], test_drives: [], appointments: [], bookings: [], staff: [], users: [] })
      const r = await say(t)
      if (want) expect(r).toContain(want)
    })
  }
})

describe('bare name card shows notes (v1.0.2039)', () => {
  it('notes', async () => {
    mock({ customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), assignedTo: S('บี'), stage: S('lead') }]], followups: [], customer_notes: [['N1', { text: S('รอโบนัสสิ้นปี'), time: S('2026-12-06T10:00:00Z'), staff: S('บี') }]] })
    expect(await say('วิภา')).toContain('รอโบนัสสิ้นปี')
  })
})
