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
describe('LINE finance docs got / missing (v1.0.2079)', () => {
  const data = {
    customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), occupation: S('พนักงานบริษัทเอกชน') }], ['C2', { firstName: S('มานี'), lastName: S('ใจดี'), phone: S('0800000002'), assignedTo: S('บี') }]],
    finance_applications: [['F1', { customerId: S('C1'), custName: S('วิภา ทดสอบ'), status: S('submitted'), documents: A(['บัตรประชาชน']), occupation: S('พนักงานบริษัทเอกชน'), bank: S('ธนาคารทดสอบ'), submittedDate: S('2026-12-10') }]],
  }
  it('วิภาได้ทะเบียนบ้าน สลิปแล้ว → PATCH documents, reply missing + bubble', async () => {
    mock(data)
    const r = await say('วิภาได้ทะเบียนบ้าน สลิปแล้ว')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/finance_applications/F1'))
    expect(p.body.fields.documents.arrayValue.values.map(v => v.stringValue)).toEqual(['บัตรประชาชน', 'ทะเบียนบ้าน', 'สลิปเงินเดือน หรือหนังสือรับรองเงินเดือน'])
    expect(r).toContain('เอกสาร 3/4')
    expect(r).toContain('☐ Statement บัญชีเงินเดือน 3-6 เดือน')
    expect(r).toContain('ยังขาดเอกสารอีก 1 อย่าง')
  })
  it('เอกสารวิภาครบแล้ว → all ticked', async () => {
    mock(data)
    const r = await say('เอกสารวิภาครบแล้ว')
    expect(r).toContain('เอกสารครบแล้ว')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/finance_applications/F1'))
    expect(p.body.fields.documents.arrayValue.values).toHaveLength(4)
  })
  it('วิภาขาดเอกสารอะไร → no write, lists missing', async () => {
    mock(data)
    const r = await say('วิภาขาดเอกสารอะไร')
    expect(calls.some(c => c.method === 'PATCH')).toBe(false)
    expect(r).toContain('เอกสาร 1/4')
    expect(r).toContain('☐ ทะเบียนบ้าน')
  })
  it('no application → tells how to open one', async () => {
    mock(data)
    const r = await say('มานีได้บัตรประชาชนแล้ว')
    expect(r).toContain('ยังไม่มีใบยื่นไฟแนนซ์ของ มานี ใจดี')
  })
  it('stranger gets nothing', async () => {
    mock(data)
    await say('วิภาได้บัตรประชาชนแล้ว', 'STRANGER')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('finance_applications'))).toBe(false)
  })
})

import { finDocsMorningLines, buildMorningReminder } from './daily-report.js'
describe('09:00 finance docs line (v1.0.2080)', () => {
  const today = '2026-12-12'
  const apps = [
    { custName: 'คุณวิภา ทดสอบ', status: 'submitted', documents: ['บัตรประชาชน'], occupation: 'พนักงานบริษัทเอกชน', submittedDate: '2026-12-09' },
    { custName: 'มานี ใจดี', status: 'pending', documents: ['บัตรประชาชน', 'สลิปเงินเดือน', 'Statement 3 เดือน', 'ทะเบียนบ้าน'], submittedDate: '2026-12-01' },
    { custName: 'ชูใจ', status: 'approved', documents: [], submittedDate: '2026-12-01' },
  ]
  it('lists only open apps with missing docs', () => {
    const l = finDocsMorningLines(apps, today)
    expect(l[0]).toBe('📄 เอกสารไฟแนนซ์ยังไม่ครบ 1 ราย')
    expect(l[1]).toContain('วิภา ขาด 3 อย่าง')
    expect(l[1]).toContain('ยื่นมา 3 วัน')
    expect(finDocsMorningLines([], today)).toEqual([])
  })
  it('appears in 09:00 reminder', () => {
    const text = buildMorningReminder({ bookings: [], customers: [], followups: [], testDrives: [], finApps: apps }, { today })
    expect(text).toContain('เอกสารไฟแนนซ์ยังไม่ครบ 1 ราย')
  })
})

describe('LINE finance result → finance_applications (v1.0.2082)', () => {
  const data = {
    customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี') }]],
    finance_applications: [['F1', { customerId: S('C1'), custName: S('วิภา ทดสอบ'), status: S('submitted'), bank: S('ธนาคารทดสอบ'), submittedDate: S('2026-12-10') }]],
  }
  for (const [txt, st] of [['วิภาผ่านไฟแนนซ์แล้ว', 'approved'], ['วิภาไฟแนนซ์ผ่านแล้ว', 'approved'], ['วิภาไฟแนนซ์อนุมัติแล้ว', 'approved'], ['วิภาไฟแนนซ์ไม่ผ่าน ติดบูโร', 'rejected']]) {
    it(txt, async () => {
      mock(data)
      const r = await say(txt)
      const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/finance_applications/F1'))
      expect(p?.body.fields.status.stringValue, r).toBe(st)
      expect(r).toContain('Google Sheet')
    })
  }
  it('typed approved amount below the request → extra down payment (v1.0.2836)', async () => {
    const N = v => ({ integerValue: String(v) })
    for (const txt of ['วิภาไฟแนนซ์ผ่านแล้ว 7 แสน', 'วิภาไฟแนนซ์อนุมัติแล้ว ยอดจัด 700,000']) {
      mock({ ...data, finance_applications: [['F1', { ...data.finance_applications[0][1], loanAmount: N(800000), downPayment: N(200000), tenure: N(60), rate: { doubleValue: 2.4 }, monthlyPayment: N(14933) }]] })
      const r = await say(txt)
      const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/finance_applications/F1'))
      expect(p?.body.fields, r).toMatchObject({ status: S('approved'), loanAmount: N(700000), downPayment: N(300000), monthlyPayment: N(13067) })
      expect(r).toContain('ดาวน์เพิ่ม ฿100,000')
      expect(r).toContain('เงินดาวน์ที่ต้องเตรียม')
    }
  })
  it('วิภารอผลไฟแนนซ์ → no status change', async () => {
    mock(data)
    await say('วิภารอผลไฟแนนซ์อยู่')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/finance_applications/'))).toBe(false)
  })
})

describe('LINE trade-in add (v1.0.2083)', () => {
  const data = { customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('S07') }]] }
  it('creates trade_ins appraisal + note', async () => {
    mock(data)
    const r = await say('วิภามีรถเทิร์น ฮอนด้า ซิตี้ 2018 ไมล์ 8 หมื่น')
    const p = calls.find(c => c.method === 'POST' && c.url.endsWith('/trade_ins'))
    expect(p.body.fields.oldCar.stringValue).toBe('ฮอนด้า ซิตี้ 2018')
    expect(p.body.fields.mileage.integerValue).toBe('80000')
    expect(p.body.fields.newCar.stringValue).toBe('S07')
    expect(p.body.fields.status.stringValue).toBe('appraisal')
    expect(r).toContain('เปิดรายการรถเทิร์นของ วิภา ทดสอบ')
  })
  it('updates open appraisal instead of duplicating', async () => {
    mock({ ...data, trade_ins: [['T1', { customerId: S('C1'), customer: S('วิภา ทดสอบ'), status: S('appraisal'), oldCar: S('—') }]] })
    const r = await say('วิภามีรถเทิร์น Vios 2015')
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/trade_ins'))).toBe(false)
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/trade_ins/T1'))
    expect(p.body.fields.oldCar.stringValue).toBe('Vios 2015')
    expect(r).toContain('อัปเดตรายการรถเทิร์น')
  })
})

describe('LINE color/budget (v1.0.2084)', () => {
  const data = { customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('S07') }]] }
  it('วิภาอยากได้สีขาว → interestedColor', async () => {
    mock(data)
    const r = await say('วิภาอยากได้สีขาว')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/customers/C1'))
    expect(p.body.fields.interestedColor.stringValue).toBe('ขาว')
    expect(r).toContain('สีที่อยากได้ ขาว')
  })
  it('วิภางบ 8 แสน → budget', async () => {
    mock(data)
    const r = await say('วิภางบ 8 แสน')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/customers/C1'))
    expect(p.body.fields.budget.integerValue).toBe('800000')
    expect(r).toContain('งบ 800,000 บาท')
  })
})

describe('LINE pay for customer shows affordability (v1.0.2087)', () => {
  it('วิภาผ่อนเท่าไหร่ with income', async () => {
    mock({ customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('DEEPAL S07'), monthlyIncome: I(30000) }]] })
    const r = await say('วิภาผ่อนเท่าไหร่')
    expect(r).toContain('รายได้ลูกค้า ฿30,000/เดือน')
  })
})

describe('LINE promo for a customer (v1.0.2090)', () => {
  const A2 = vals => ({ arrayValue: { values: vals.map(S) } })
  const prog = { type: S('showroom'), title: S('ลดส่งท้ายปี'), brand: S('Deepal'), models: A2(['S07']), dateFrom: S('2026-01-01'), dateTo: S('2099-12-31'), amount: I(30000), gift: S('ฟิล์ม'), status: S('active') }
  it('ส่งโปรให้วิภา → promo of interested model + greeting bubble', async () => {
    mock({ customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('DEEPAL S07') }]], sales_programs: [['P1', prog]] })
    const r = await say('ส่งโปรให้วิภา')
    expect(r).toContain('สนใจ DEEPAL S07')
    expect(r).toContain('สวัสดีครับคุณวิภา')
  })
  it('no interested model → ask to set it', async () => {
    mock({ customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี') }]], sales_programs: [['P1', prog]] })
    const r = await say('ส่งโปรให้วิภา')
    expect(r).toContain('ยังไม่รู้ว่า วิภา ทดสอบ สนใจรุ่นไหน')
  })
})

import { modelsInBudget } from '../src/utils/custPref.js'
describe('budget fit (v1.0.2092)', () => {
  it('modelsInBudget picks closest under budget per model', () => {
    const cat = [{ brand: 'A', model: 'X', variant: 'Std', price: 700000 }, { brand: 'A', model: 'X', variant: 'Top', price: 790000 }, { brand: 'B', model: 'Y', price: 950000 }, { brand: 'C', model: 'Z', price: 500000 }]
    expect(modelsInBudget(cat, 800000)).toEqual([{ label: 'A X Top', price: 790000 }, { label: 'C Z', price: 500000 }])
    expect(modelsInBudget(cat, 0)).toEqual([])
  })
  it('LINE budget reply lists fitting models or over-budget warning', async () => {
    mock({ customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('DEEPAL S07') }]] })
    const r = await say('วิภางบ 8 แสน')
    expect(r).toMatch(/รุ่นที่เข้างบ|เกินงบ/)
  })
})

describe('LINE open finance application (v1.0.2098)', () => {
  const cust = ['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('DEEPAL S07'), occupation: S('พนักงานบริษัทเอกชน') }]
  it('creates finance_applications with computed numbers', async () => {
    mock({ customers: [cust], finance_banks: [['B1', { name: S('กสิกรไทย'), rates: { mapValue: { fields: { '72': { doubleValue: 2.5 } } } } }]] })
    const r = await say('ยื่นไฟแนนซ์ วิภา กสิกร ดาวน์ 25% 72 งวด')
    const p = calls.find(c => c.method === 'POST' && c.url.endsWith('/finance_applications'))
    expect(p.body.fields.customerId.stringValue).toBe('C1')
    expect(p.body.fields.tenure.integerValue).toBe('72')
    expect(p.body.fields.bank.stringValue).toBe('กสิกรไทย')
    expect(p.body.fields.rate.doubleValue).toBe(2.5)
    expect(p.body.fields.occupation.stringValue).toBe('พนักงานบริษัทเอกชน')
    expect(r).toContain('เปิดใบยื่นไฟแนนซ์ วิภา ทดสอบ แล้ว')
    expect(r).toContain('สวัสดีครับคุณวิภา')
  })
  it('existing open app → no duplicate', async () => {
    mock({ customers: [cust], finance_applications: [['F1', { customerId: S('C1'), status: S('submitted'), bank: S('X') }]] })
    const r = await say('ยื่นไฟแนนซ์ วิภา')
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/finance_applications'))).toBe(false)
    expect(r).toContain('มีใบยื่นไฟแนนซ์อยู่แล้ว')
  })
})
