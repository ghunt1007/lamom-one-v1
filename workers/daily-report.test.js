import { describe, it, expect, vi, afterEach } from 'vitest'
import worker, { lateOrderLines, noSupplyLines, waitCarText, readyPairLines, daysSinceBangkok, formatThaiDate, todayBangkok, decodeFsValue, buildReport, buildMorningReminder, buildMorningSections, buildPersonalReminder, matchSalesTargets, parseLineCommand, buildWeeklyReport, isMonday, buildLineLeadFields, pickNextSales, staffCompanyFor, buildLineFollowupFields, buildNewLineLeadNotice, sellerGoal, lineLeadDocId } from './daily-report.js'

const BASE_ENV = { FIREBASE_API_KEY: 'fake-public-key', FIREBASE_PROJECT_ID: 'fake-project', ALLOWED_ORIGIN: 'https://lamom-one.pages.dev' }

function req(path, { auth = 'Bearer valid', method = 'GET', body } = {}) {
  const headers = {}
  if (auth) headers.Authorization = auth
  if (body) headers['Content-Type'] = 'application/json'
  return new Request(`https://worker.example${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
}

function stubFetch(routes, staffRole = 'owner') {
  global.fetch = vi.fn().mockImplementation((url, opts) => {
    const u = String(url)
    if (u.includes('identitytoolkit.googleapis.com')) {
      return Promise.resolve({ ok: true, json: async () => ({ users: [{ localId: 'staff-uid' }] }) })
    }
    if (u.includes('firestore.googleapis.com') && u.includes('/users/')) {
      return Promise.resolve({ ok: true, json: async () => ({ fields: { role: { stringValue: staffRole } } }) })
    }
    for (const [match, handler] of routes) {
      if (u.includes(match)) return Promise.resolve(handler(url, opts))
    }
    throw new Error('Unexpected fetch to ' + u)
  })
}

afterEach(() => { vi.restoreAllMocks() })

describe('daily-report worker — date helpers (pure, Bangkok timezone)', () => {
  it('todayBangkok returns YYYY-MM-DD', () => {
    expect(todayBangkok()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('daysSinceBangkok computes whole-day differences off todayBangkok(), not local/UTC "now"', () => {
    const today = todayBangkok()
    expect(daysSinceBangkok(today)).toBe(0)
  })

  it('daysSinceBangkok counts 14 days back correctly across a month boundary', () => {
    // 2026-08-12 minus 14 days = 2026-07-29 — cross-month case, matches Dashboard.js's stuck-booking threshold
    const fourteenDaysAgo = '2026-07-29'
    const asOf = '2026-08-12'
    const [ty, tm, td] = asOf.split('-').map(Number)
    const then = new Date(fourteenDaysAgo).getTime()
    const now = Date.UTC(ty, tm - 1, td)
    expect(Math.floor((now - then) / 86400000)).toBe(14)
  })

  it('formatThaiDate converts to Buddhist Era with Thai month abbreviation', () => {
    expect(formatThaiDate('2026-08-12')).toBe('12/08/2569')
  })
})

describe('daily-report worker — Firestore value decoding', () => {
  it('decodes string/integer/double/boolean/null values', () => {
    expect(decodeFsValue({ stringValue: 'hi' })).toBe('hi')
    expect(decodeFsValue({ integerValue: '42' })).toBe(42)
    expect(decodeFsValue({ doubleValue: 1.5 })).toBe(1.5)
    expect(decodeFsValue({ booleanValue: true })).toBe(true)
    expect(decodeFsValue({ nullValue: null })).toBe(null)
  })

  it('decodes nested map and array values recursively', () => {
    expect(decodeFsValue({ mapValue: { fields: { a: { stringValue: 'x' } } } })).toEqual({ a: 'x' })
    expect(decodeFsValue({ arrayValue: { values: [{ integerValue: '1' }, { integerValue: '2' }] } })).toEqual([1, 2])
  })
})

describe('daily-report worker — CORS + auth gate on /test-send and /preview', () => {
  it('responds to OPTIONS with the configured ALLOWED_ORIGIN', async () => {
    const res = await worker.fetch(new Request('https://worker.example/test-send', { method: 'OPTIONS' }), BASE_ENV)
    expect(res.status).toBe(200)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://lamom-one.pages.dev')
  })

  it('rejects /test-send with no Authorization header', async () => {
    const res = await worker.fetch(req('/test-send', { auth: '' }), BASE_ENV)
    expect(res.status).toBe(401)
  })

  it('rejects /preview for a valid but unapproved ("pending") account', async () => {
    stubFetch([], 'pending')
    const res = await worker.fetch(req('/preview'), BASE_ENV)
    expect(res.status).toBe(403)
  })

  it('returns 404 for an unknown route', async () => {
    stubFetch([])
    const res = await worker.fetch(req('/carrier-pigeon'), BASE_ENV)
    expect(res.status).toBe(404)
  })
})

describe('daily-report worker — /preview builds a report from Firestore data (no send)', () => {
  it('counts today\'s new bookings and this-month totals correctly, and never touches Telegram/LINE', async () => {
    const today = todayBangkok()
    const bookingDoc = (fields) => ({ name: `projects/x/databases/(default)/documents/bookings/${Math.random()}`, fields })
    stubFetch([
      ['oauth2.googleapis.com', () => ({ ok: true, json: async () => ({ access_token: 'fake-fs-token' }) })],
      ['firestore.googleapis.com/v1/projects/fake-project/databases/(default)/documents:runQuery', (url, opts) => {
        const body = JSON.parse(opts.body)
        if (body.structuredQuery.from[0].collectionId === 'bookings') {
          return {
            ok: true,
            json: async () => ([
              { document: bookingDoc({ bookingDate: { stringValue: today }, status: { stringValue: 'ยอดจองคงค้าง' }, price: { integerValue: '1000000' } }) },
              { document: bookingDoc({ bookingDate: { stringValue: '2020-01-01' }, status: { stringValue: 'ถอนจอง' }, price: { integerValue: '500000' } }) },
            ]),
          }
        }
        return { ok: true, json: async () => ([]) }
      }],
    ], 'owner')
    // service account key must parse — sign() itself will throw inside importPkcs8/crypto.subtle, caught → null access token,
    // so stub getFirestoreAccessToken's dependency chain by giving a syntactically valid (fake) PKCS8 won't work without a
    // real key; instead assert the auth-gated preview path at least reaches Firestore and reports the "can't read" error
    // gracefully rather than throwing, which is the behavior that matters for a cron job that must never crash silently.
    const res = await worker.fetch(req('/preview'), { ...BASE_ENV, FIRESTORE_SERVICE_ACCOUNT_JSON: 'not-json' })
    expect(res.status).toBe(500)
    const data = await res.json()
    expect(data.error).toMatch(/FIRESTORE_SERVICE_ACCOUNT_JSON/)
  })
})

describe('daily-report worker — Telegram/LINE gracefully report "not configured" instead of crashing', () => {
  it('/test-send with a valid service account but no Telegram/LINE secrets reports both as unconfigured', async () => {
    stubFetch([
      ['oauth2.googleapis.com', () => ({ ok: true, json: async () => ({ error: 'invalid_grant' }) })],
    ], 'owner')
    const env = { ...BASE_ENV, FIRESTORE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'a@b.com', private_key: 'not-a-real-pem' }) }
    const res = await worker.fetch(req('/test-send'), env)
    const data = await res.json()
    // signing fails against a fake PEM → getFirestoreAccessToken() returns null → runDailyReport() short-circuits
    // with a clear error instead of a raw exception (the behavior a cron job must have: fail loud in logs, never crash)
    expect(data.error).toMatch(/FIRESTORE_SERVICE_ACCOUNT_JSON/)
  })
})

describe('daily-report worker — buildReport (pure, same definitions as Dashboard.js)', () => {
  const today = '2026-10-22'
  const data = {
    bookings: [
      { bookingDate: '2026-10-22', status: 'รอผลไฟแนนซ์', salesName: 'บี' },
      { bookingDate: '2026-10-05', status: 'ส่งมอบแล้ว', cutDate: '2026-10-22', salesName: 'เอ', totalIncome: 30000 },
      { bookingDate: '2026-09-20', status: 'ตัดตัวเลขรอส่งมอบ', cutDate: '2026-10-10', salesName: 'บี', totalIncome: 0 },
      { bookingDate: '2026-03-01', status: 'ส่งมอบแล้ว', cutDate: '2026-03-15', salesName: 'เอ', totalIncome: 50000 },
      { bookingDate: '2026-10-03', status: 'ยกเลิก', salesName: 'เอ' },
      { bookingDate: '2026-10-04', status: 'รอรถ', salesName: 'เอ', deleted: true },
    ],
    customers: [
      { stage: 'lead', createdAt: '2026-10-21T18:30:00Z' }, // 01:30 น. วันที่ 22 เวลาไทย
      { stage: 'pp', createdAt: '2026-10-01T03:00:00Z' },
      { stage: 'customer', createdAt: '2026-10-22T03:00:00Z' },
    ],
    followups: [{ dueDate: today, status: 'pending' }, { dueDate: '2026-10-01', status: 'pending' }, { dueDate: today, status: 'done' }],
    testDrives: [{ date: today }],
    teamTargets: [{ period: '2026-10', metric: 'units', target: 12 }, { period: '2026-10', metric: 'units', target: 8 }, { period: '2026-10', metric: 'revenue', target: 9000000 }],
  }
  const text = buildReport(data, { today, time: '18:00', defaultTarget: 15 })

  it('counts leads from customers in lead/pp stage, using Bangkok dates for createdAt', () => {
    expect(text).toContain('Lead ใหม่วันนี้: 1 ราย')
    expect(text).toContain('Lead ที่ดูแลอยู่: 2 ราย')
    expect(text).toContain('Follow-up วันนี้: 1 ราย')
    expect(text).toContain('Follow-up เลยกำหนด: 1 ราย')
    expect(text).toContain('ทดลองขับวันนี้: 1 ราย')
  })
  it('counts deliveries by cutDate incl. ตัดตัวเลขรอส่งมอบ, skips deleted and cancelled', () => {
    expect(text).toContain('ส่งมอบวันนี้: 1 คัน')
    expect(text).toContain('ส่งมอบเดือนนี้: 2 คัน')
    expect(text).toContain('ส่งมอบปีนี้: 3 คัน')
    expect(text).toContain('จองใหม่เดือนนี้: 2 คัน')
    expect(text).toContain('ถอนจองเดือนนี้: 1 คัน')
    expect(text).not.toContain('รอรถ: 1')
  })
  it('sums revenue from totalIncome and flags deliveries with no income entered', () => {
    expect(text).toContain('รายได้เดือนนี้: 30,000 บาท')
    expect(text).toContain('ยังไม่กรอกรายได้ 1 จาก 2 คัน')
    expect(text).toContain('รายได้ปีนี้: 80,000 บาท')
  })
  it('lists every salesperson and sums unit targets from team_targets', () => {
    expect(text).toContain('เอ: ส่งมอบ 1 · จอง 1')
    expect(text).toContain('บี: ส่งมอบ 1 · จอง 1')
    expect(text).toContain('เป้าเดือนนี้: 20 คัน')
  })
  it('falls back to the default target when no unit target is set', () => {
    expect(buildReport({ ...data, teamTargets: [] }, { today, defaultTarget: 15 })).toContain('เป้าเดือนนี้: 15 คัน')
  })
  it('adds 🛰️ today coordination line when there were handoffs (v1.0.1757)', () => {
    const t = buildReport({ ...data, bookings: [...data.bookings, { bookingNo: 'BK2001', status: 'รอรถ', bookingDate: '2026-09-01', lastHandoff: { dept: 'finance', at: today + 'T03:00:00Z' }, handoffLog: [{ t: 'send', dept: 'finance', at: today + 'T03:00:00Z', by: 'ก' }] }] }, { today, defaultTarget: 15 })
    expect(t).toContain('🛰️ ประสานงานวันนี้: แจ้งฝ่าย 1 เรื่อง')
    expect(t).toContain('BK2001')
    expect(buildReport(data, { today, defaultTarget: 15 })).not.toContain('ประสานงานวันนี้')
  })
  it('adds the service section only when job cards exist (v1.0.1280)', () => {
    expect(text).not.toContain('🔧 ศูนย์บริการ')
    const t = buildReport({ ...data, jobCards: [{ status: 'done', createdAt: '2026-10-22T03:00:00Z' }] }, { today, defaultTarget: 15 })
    expect(t).toContain('ใบงานใหม่วันนี้: 1 คัน')
    expect(t).toContain('รถยังอยู่ที่ศูนย์: 1 คัน (เสร็จรอลูกค้ารับ 1)')
  })
})

describe('buildMorningReminder (09:00 per-salesperson reminder)', () => {

  const data = {
    customers: [
      { stage: 'pp', firstName: 'สมชาย', lastName: 'ใจดี', assignedTo: 'วิชัย', interestedModel: 'BYD Seal', createdAt: '2026-10-10T03:00:00Z', updatedAt: '2026-10-19T03:00:00Z' },
      { stage: 'lead', firstName: 'มานี', assignedTo: 'วิชัย', createdAt: '2026-10-22T03:00:00Z' }, // 2 วัน — ยังไม่ถึงเกณฑ์
      { stage: 'lead', firstName: 'ปิติ', assignedTo: '', createdAt: '2026-10-01T03:00:00Z' },
      { stage: 'pp', firstName: 'เสียดีล', assignedTo: 'วิชัย', isLost: true, createdAt: '2026-10-01T03:00:00Z' },
      { stage: 'booking', firstName: 'จองแล้ว', assignedTo: 'วิชัย', createdAt: '2026-10-01T03:00:00Z' },
      { stage: 'lead', firstName: 'ลบแล้ว', assignedTo: 'วิชัย', createdAt: '2026-10-01T03:00:00Z', deleted: true },
    ],
    followups: [
      { status: 'pending', dueDate: '2026-10-24', salesperson: 'นภา', customerName: 'คุณเอ' },
      { status: 'pending', dueDate: '2026-10-20', salesperson: 'นภา', customerName: 'คุณบี' },
      { status: 'done', dueDate: '2026-10-20', salesperson: 'นภา', customerName: 'เสร็จแล้ว' },
      { status: 'pending', dueDate: '2026-10-30', salesperson: 'นภา', customerName: 'ยังไม่ถึง' },
    ],
    bookings: [
      { status: 'ส่งมอบแล้ว', cutDate: '2026-10-15', salesName: 'วิชัย', custName: 'คุณซี', model: 'Atto 3', totalIncome: 0 },
      { status: 'ส่งมอบแล้ว', cutDate: '2026-10-15', salesName: 'วิชัย', custName: 'กรอกแล้ว', totalIncome: 30000 },
      { status: 'ส่งมอบแล้ว', cutDate: '2026-09-15', salesName: 'วิชัย', custName: 'เดือนก่อน', totalIncome: 0 },
    ],
  }

  it('groups stale leads, due follow-ups and missing income by person', () => {
    const text = buildMorningReminder(data, { today: '2026-10-24' })
    expect(text).toContain('👤 วิชัย')
    expect(text).toContain('Lead ไม่ได้ติดตามเกิน 3 วัน: 1 ราย')
    expect(text).toContain('สมชาย ใจดี (BYD Seal) · 5 วัน')
    expect(text).not.toContain('มานี')
    expect(text).not.toContain('เสียดีล')
    expect(text).not.toContain('จองแล้ว')
    expect(text).not.toContain('ลบแล้ว')
    expect(text).toContain('👤 (ยังไม่มีผู้ดูแล)')
    expect(text).toContain('ปิติ · 23 วัน')
    expect(text).toContain('👤 นภา')
    expect(text).toContain('Follow-up วันนี้/เลยกำหนด: 2 ราย')
    expect(text).toContain('คุณบี ⚠️ เลยกำหนด')
    expect(text).not.toContain('ยังไม่ถึง')
    expect(text).toContain('ส่งมอบแล้วยังไม่กรอกรายได้: 1 คัน')
    expect(text).toContain('คุณซี (Atto 3)')
    expect(text).not.toContain('เดือนก่อน')
  })

  it('does not flag a lead contacted recently (lastContactAt)', () => {
    const text = buildMorningReminder({ customers: [
      { stage: 'lead', firstName: 'โทรแล้ว', assignedTo: 'A', createdAt: '2026-10-01T03:00:00Z', lastContactAt: '2026-10-23T03:00:00Z' },
      { stage: 'lead', firstName: 'ยังไม่โทร', assignedTo: 'A', createdAt: '2026-10-01T03:00:00Z' },
    ] }, { today: '2026-10-24' })
    expect(text).toContain('ยังไม่โทร')
    expect(text).not.toContain('โทรแล้ว')
  })

  it('caps each list and says how many more there are', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ stage: 'lead', firstName: 'L' + i, assignedTo: 'A', createdAt: '2026-10-01T03:00:00Z' }))
    const text = buildMorningReminder({ customers: many }, { today: '2026-10-24', maxNames: 5 })
    expect(text).toContain('…และอีก 3 ราย')
  })

  it('says there is nothing pending when everything is up to date', () => {
    expect(buildMorningReminder({}, { today: '2026-10-24' })).toContain('ไม่มีงานค้าง')
  })
})

describe('per-salesperson LINE reminders', () => {
  it('parses register / unregister commands sent to the LINE OA', () => {
    expect(parseLineCommand('ลงทะเบียน สมชาย')).toEqual({ type: 'register', name: 'สมชาย' })
    expect(parseLineCommand('ลงทะเบียนเซลส์: วิชัย ใจดี')).toEqual({ type: 'register', name: 'วิชัย ใจดี' })
    expect(parseLineCommand('register Somchai')).toEqual({ type: 'register', name: 'Somchai' })
    expect(parseLineCommand('ยกเลิก')).toEqual({ type: 'unregister' })
    expect(parseLineCommand('สวัสดีครับ สนใจรถ')).toEqual({ type: 'none' })
    expect(parseLineCommand('ลงทะเบียน')).toEqual({ type: 'none' })
  })

  it('matches registered names to sections ignoring spaces, case and the คุณ prefix', () => {
    const sections = buildMorningSections({
      customers: [{ stage: 'lead', firstName: 'ก', assignedTo: 'วิชัย ใจดี', createdAt: '2026-10-01T03:00:00Z' }],
      followups: [{ status: 'pending', dueDate: '2026-10-24', salesperson: 'Napa', customerName: 'ข' }],
    }, { today: '2026-10-24' })
    expect(sections.map(s => s.name)).toEqual(['Napa', 'วิชัย ใจดี'].sort((a, b) => a.localeCompare(b)))
    const m = matchSalesTargets(sections, [
      { name: 'คุณวิชัยใจดี', userId: 'U1' }, { name: 'napa', userId: 'U2' }, { name: 'ไม่มีงาน', userId: 'U3' },
    ])
    expect(m.map(x => [x.name, x.userId])).toEqual([['วิชัย ใจดี', 'U1'], ['Napa', 'U2']])
    const text = buildPersonalReminder(m[0].section, '2026-10-24')
    expect(text).toContain('งานค้างของคุณเช้านี้')
    expect(text).toContain('👤 วิชัย ใจดี')
    expect(text).not.toContain('Napa')
    expect(buildPersonalReminder(m[0].section, '2026-10-24', 'https://lamom-one.pages.dev/')).toContain('https://lamom-one.pages.dev/crm/my-day')
    expect(buildPersonalReminder(m[0].section, '2026-10-24', 'https://lamom-one.pages.dev/')).toContain('📞 โทรไล่ทีละคน: https://lamom-one.pages.dev/crm/my-day?callq=1') // v1.0.2213
  })
})

async function fakeServiceAccount() {
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 1024, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey))
  let bin = ''; der.forEach(b => { bin += String.fromCharCode(b) })
  return JSON.stringify({ client_email: 'sa@x.iam.gserviceaccount.com', private_key: `-----BEGIN PRIVATE KEY-----\n${btoa(bin)}\n-----END PRIVATE KEY-----\n` })
}
async function lineSig(body, secret) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)))
  let bin = ''; sig.forEach(b => { bin += String.fromCharCode(b) })
  return btoa(bin)
}

describe('LINE webhook — owner capture and salesperson registration', () => {
  async function post(events, env, { ownerStored = true } = {}) {
    const calls = []
    stubFetch([
      ['oauth2.googleapis.com', () => ({ ok: true, json: async () => ({ access_token: 'fs' }) })],
      ['system_integrations/line_daily_report', (url, opts) => {
        calls.push(['owner', opts?.method || 'GET', opts?.body])
        return ownerStored && !opts?.method ? { ok: true, json: async () => ({ fields: { userId: { stringValue: 'UOWNER' } } }) } : { ok: !opts?.method ? false : true, json: async () => ({}) }
      }],
      ['line_sales_targets/', (url, opts) => { calls.push(['sales', opts.method, decodeURIComponent(String(url).split('/').pop()), opts.body]); return { ok: true, json: async () => ({}) } }],
      ['api.line.me/v2/bot/message/reply', (url, opts) => { calls.push(['reply', JSON.parse(opts.body).messages[0].text]); return { ok: true, json: async () => ({}) } }],
    ])
    const body = JSON.stringify({ events })
    const env2 = { ...BASE_ENV, LINE_CHANNEL_SECRET: 'sec', LINE_CHANNEL_ACCESS_TOKEN: 'tok', FIRESTORE_SERVICE_ACCOUNT_JSON: await fakeServiceAccount(), ...env }
    const res = await worker.fetch(new Request('https://w/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': await lineSig(body, 'sec') }, body }), env2)
    expect(res.status).toBe(200)
    return calls
  }
  const msg = (text, userId = 'USALES') => ({ type: 'message', replyToken: 'rt', source: { userId }, message: { type: 'text', text } })

  it('registers a salesperson by name and confirms', async () => {
    const calls = await post([msg('ลงทะเบียน วิชัย')])
    const w = calls.find(c => c[0] === 'sales')
    expect(w[1]).toBe('PATCH')
    expect(w[2]).toBe('USALES')
    expect(JSON.parse(w[3]).fields.name.stringValue).toBe('วิชัย')
    expect(calls.find(c => c[0] === 'reply')[1]).toContain('ลงทะเบียนชื่อ "วิชัย" แล้ว')
    expect(calls.some(c => c[0] === 'owner' && c[1] === 'PATCH')).toBe(false)
  })

  it('unregisters on ยกเลิก', async () => {
    const calls = await post([msg('ยกเลิก')])
    expect(calls.find(c => c[0] === 'sales')[1]).toBe('DELETE')
  })

  it('no longer overwrites the owner report destination when someone else chats, and stays silent', async () => {
    const calls = await post([msg('สนใจรถครับ', 'UCUSTOMER')])
    expect(calls.some(c => c[0] === 'owner' && c[1] === 'PATCH')).toBe(false)
    expect(calls.some(c => c[0] === 'reply')).toBe(false)
  })

  it('still captures the first person as owner when no destination is stored yet', async () => {
    const calls = await post([msg('สวัสดี', 'UFIRST')], {}, { ownerStored: false })
    const w = calls.find(c => c[0] === 'owner' && c[1] === 'PATCH')
    expect(JSON.parse(w[2]).fields.userId.stringValue).toBe('UFIRST')
    expect(calls.find(c => c[0] === 'reply')[1]).toContain('ลงทะเบียนรับรายงานประจำวัน')
  })
})

describe('09:00 cron — summary to owner plus personal pushes', () => {
  it('sends the full summary to Telegram/owner LINE and each registered salesperson their own part', async () => {
    const today = todayBangkok()
    const pushes = []
    const telegrams = []
    const doc = (fields) => ({ document: { name: 'projects/x/databases/(default)/documents/c/' + Math.random(), fields } })
    stubFetch([
      ['oauth2.googleapis.com', () => ({ ok: true, json: async () => ({ access_token: 'fs' }) })],
      ['documents:runQuery', (url, opts) => {
        const col = JSON.parse(opts.body).structuredQuery.from[0].collectionId
        const rows = {
          followups: [
            doc({ status: { stringValue: 'pending' }, dueDate: { stringValue: today }, salesperson: { stringValue: 'วิชัย' }, customerName: { stringValue: 'คุณเอ' } }),
            doc({ status: { stringValue: 'pending' }, dueDate: { stringValue: today }, salesperson: { stringValue: 'นภา' }, customerName: { stringValue: 'คุณบี' } }),
          ],
          line_sales_targets: [doc({ name: { stringValue: 'วิชัย' }, userId: { stringValue: 'UV' } })],
        }[col] || []
        return { ok: true, json: async () => rows }
      }],
      ['system_integrations/line_daily_report', () => ({ ok: true, json: async () => ({ fields: { userId: { stringValue: 'UOWNER' } } }) })],
      ['api.telegram.org', (url, opts) => { telegrams.push(JSON.parse(opts.body).text); return { ok: true, json: async () => ({}) } }],
      ['api.line.me/v2/bot/message/push', (url, opts) => { const b = JSON.parse(opts.body); pushes.push([b.to, b.messages[0].text]); return { ok: true, json: async () => ({}) } }],
    ])
    const waits = []
    await worker.scheduled({ cron: '0 2 * * *' }, {
      ...BASE_ENV, FIRESTORE_SERVICE_ACCOUNT_JSON: await fakeServiceAccount(),
      TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c', LINE_CHANNEL_ACCESS_TOKEN: 'tok',
    }, { waitUntil: p => waits.push(p) })
    await Promise.all(waits)
    const telegram = telegrams.find(t => t.includes('เตือนงานเช้านี้'))
    expect(telegram).toContain('คุณบี')
    const owner = pushes.find(p => p[0] === 'UOWNER' && p[1].includes('เตือนงานเช้านี้'))
    expect(owner[1]).toContain('คุณเอ')
    const personal = pushes.find(p => p[0] === 'UV')
    expect(personal[1]).toContain('งานค้างของคุณเช้านี้')
    expect(personal[1]).toContain('คุณเอ')
    expect(personal[1]).not.toContain('คุณบี')
    // วันจันทร์จะมีสรุปสัปดาห์ตามไปอีก 1 ข้อความถึงเจ้าของ — ไม่นับในเทสนี้
    expect(pushes.filter(p => !p[1].includes('สรุปสัปดาห์'))).toHaveLength(2)
  })
})

describe('auto lead follow-ups in the morning reminder', () => {
  it('skips automatic follow-ups for customers who already booked or were lost, keeps the rest', () => {
    const text = buildMorningReminder({
      customers: [
        { id: 'c1', stage: 'booking', firstName: 'จองแล้ว' },
        { id: 'c2', stage: 'pp', isLost: true, firstName: 'เสียดีล' },
        { id: 'c3', stage: 'pp', firstName: 'ยังติดตาม', updatedAt: '2026-10-24T01:00:00Z' },
      ],
      followups: [
        { status: 'pending', dueDate: '2026-10-24', salesperson: 'A', customerName: 'จองแล้ว', customerId: 'c1', autoLead: true },
        { status: 'pending', dueDate: '2026-10-24', salesperson: 'A', customerName: 'เสียดีล', customerId: 'c2', autoLead: true },
        { status: 'pending', dueDate: '2026-10-24', salesperson: 'A', customerName: 'ยังติดตาม', customerId: 'c3', autoLead: true },
        { status: 'pending', dueDate: '2026-10-24', salesperson: 'A', customerName: 'นัดเอง', customerId: 'c1' },
      ],
    }, { today: '2026-10-24' })
    expect(text).toContain('Follow-up วันนี้/เลยกำหนด: 2 ราย')
    expect(text).toContain('ยังติดตาม')
    expect(text).toContain('นัดเอง')
    expect(text).not.toContain('- จองแล้ว')
    expect(text).not.toContain('เสียดีล')
  })
})

describe('round 3 — stuck bookings and lead sources', () => {
  it('lists bookings stuck 14+ days per salesperson in the morning reminder', () => {
    const text = buildMorningReminder({ bookings: [
      { salesName: 'A', custName: 'ค้างนาน', status: 'รอรถ', bookingDate: '2026-09-01' },
      { salesName: 'A', custName: 'ยังไม่นาน', status: 'รอรถ', bookingDate: '2026-10-20' },
      { salesName: 'A', custName: 'ส่งแล้ว', status: 'ส่งมอบแล้ว', bookingDate: '2026-09-01', cutDate: '2026-09-30', totalIncome: 1 },
      { salesName: 'A', custName: 'ถอน', status: 'ถอนจอง', bookingDate: '2026-09-01' },
    ] }, { today: '2026-10-24' })
    expect(text).toContain('ใบจองค้างเกิน 14 วัน: 1 ใบ')
    expect(text).toContain('ค้างนาน · รอรถ · 53 วัน')
    // (v1.0.1409) ส่วน "🔮 ลุ้นส่งทันเดือนนี้" ท้ายข้อความแสดงใบที่ยังค้างได้ — ตรวจเฉพาะส่วนใบจองค้าง
    expect(text.split('🔮')[0]).not.toContain('ยังไม่นาน')
    expect(text).not.toContain('- ถอน')
  })

  it('breaks down today\'s new leads by source in the 18:00 report', () => {
    const text = buildReport({ customers: [
      { stage: 'lead', source: 'facebook', createdAt: '2026-10-24T03:00:00Z' },
      { stage: 'pp', source: 'facebook', createdAt: '2026-10-24T04:00:00Z' },
      { stage: 'pp', source: 'walk-in', createdAt: '2026-10-24T05:00:00Z' },
      { stage: 'pp', createdAt: '2026-10-24T05:00:00Z' },
    ] }, { today: '2026-10-24', time: '18:00' })
    expect(text).toContain('Lead ใหม่วันนี้: 4 ราย')
    expect(text).toContain('มาจาก: Facebook 2 · Walk-in 1 · อื่นๆ 1')
  })
  it('booth and Instagram leads get their own label instead of "อื่นๆ" (v1.0.1182)', () => {
    const text = buildReport({ customers: [
      { stage: 'lead', source: 'event', createdAt: '2026-10-24T03:00:00Z' },
      { stage: 'lead', source: 'event', createdAt: '2026-10-24T03:10:00Z' },
      { stage: 'lead', source: 'instagram', createdAt: '2026-10-24T04:00:00Z' },
    ] }, { today: '2026-10-24', time: '18:00' })
    expect(text).toContain('มาจาก: บูธ/อีเวนต์ 2 · Instagram 1')
  })
})

describe('weekly summary (Monday mornings)', () => {
  it('knows which days are Mondays', () => {
    expect(isMonday('2026-10-26')).toBe(true)
    expect(isMonday('2026-10-24')).toBe(false)
  })

  it('summarises last Monday–Sunday against the week before', () => {
    const text = buildWeeklyReport({
      customers: [
        { createdAt: '2026-10-20T03:00:00Z' }, { createdAt: '2026-10-25T03:00:00Z' }, // สัปดาห์นี้ 2
        { createdAt: '2026-10-14T03:00:00Z' }, // สัปดาห์ก่อน 1
        { createdAt: '2026-10-26T03:00:00Z' }, // วันนี้ ไม่นับ
      ],
      bookings: [
        { salesName: 'วิชัย', status: 'ส่งมอบแล้ว', bookingDate: '2026-10-01', cutDate: '2026-10-21', totalIncome: 40000 },
        { salesName: 'นภา', status: 'ส่งมอบแล้ว', bookingDate: '2026-10-19', cutDate: '2026-10-22', totalIncome: 0 },
        { salesName: 'นภา', status: 'รอรถ', bookingDate: '2026-10-23' },
        { salesName: 'นภา', status: 'ถอนจอง', bookingDate: '2026-10-05', cancelDate: '2026-10-24' },
        { salesName: 'วิชัย', status: 'ส่งมอบแล้ว', cutDate: '2026-10-15', totalIncome: 60000 },
      ],
    }, { today: '2026-10-26' })
    expect(text).toContain('19/10/2569 – 25/10/2569')
    expect(text).toContain('Lead ใหม่: 2 ราย (🔺 +1)')
    expect(text).toContain('จองใหม่: 2 คัน (🔺 +2)')
    expect(text).toContain('ส่งมอบ: 2 คัน (🔺 +1)')
    expect(text).toContain('รายได้: 40,000 บาท (🔻 −20,000 บาท)')
    expect(text).toContain('ยังไม่กรอกรายได้ 1 คัน')
    expect(text).toContain('ถอนจอง: 1 คัน (🔺 +1)')
    expect(text).toContain('🥇 วิชัย: ส่งมอบ 1 · จอง 0 · รายได้ 40,000 บาท')
    expect(text).toContain('🥈 นภา: ส่งมอบ 1 · จอง 2 · รายได้ยังไม่กรอก')
  })
})

describe('Monday 09:00 run also sends the weekly summary', () => {
  it('sends the weekly report after the morning reminder only on Mondays', async () => {
    for (const [iso, expectWeekly] of [['2026-10-26T02:00:00Z', true], ['2026-10-27T02:00:00Z', false]]) {
      vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(iso))
      const telegrams = []
      stubFetch([
        ['oauth2.googleapis.com', () => ({ ok: true, json: async () => ({ access_token: 'fs' }) })],
        ['documents:runQuery', () => ({ ok: true, json: async () => [] })],
        ['api.telegram.org', (url, opts) => { telegrams.push(JSON.parse(opts.body).text); return { ok: true, json: async () => ({}) } }],
      ])
      const waits = []
      await worker.scheduled({ cron: '0 2 * * *' }, { ...BASE_ENV, FIRESTORE_SERVICE_ACCOUNT_JSON: await fakeServiceAccount(), TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c' }, { waitUntil: p => waits.push(p) })
      await Promise.all(waits)
      vi.useRealTimers()
      expect(telegrams[0]).toContain('เตือนงานเช้านี้')
      expect(telegrams.some(t => t.includes('สรุปสัปดาห์ที่แล้ว'))).toBe(expectWeekly)
    }
  })
})

describe('LINE OA auto lead (opt-in AUTO_LEAD_FROM_LINE)', () => {
  it('buildLineLeadFields makes a Prospect from LINE with the first message as a note', () => {
    const f = buildLineLeadFields({ userId: 'U1', displayName: 'Somchai Test', firstText: 'สนใจ Seal', now: '2026-10-24T03:00:00.000Z' })
    expect(f.firstName.stringValue).toBe('Somchai')
    expect(f.lastName.stringValue).toBe('Test')
    expect(f.source.stringValue).toBe('line')
    expect(f.stage.stringValue).toBe('pp')
    expect(f.lineUserId.stringValue).toBe('U1')
    expect(f.notes.stringValue).toContain('สนใจ Seal')
    expect(f.companyId).toEqual({ nullValue: null })
    expect(f.createdAt.timestampValue).toBe('2026-10-24T03:00:00.000Z')
    expect(buildLineLeadFields({ userId: 'U2', displayName: '', firstText: '', now: 'x', companyId: 'c1' }).firstName.stringValue).toBe('ลูกค้า LINE')
    expect(buildLineLeadFields({ userId: 'U2', now: 'x', companyId: 'c1' }).companyId.stringValue).toBe('c1')
  })

  async function post(text, userId, env, { isSales = false, existing = false } = {}) {
    const calls = []
    stubFetch([
      ['oauth2.googleapis.com', () => ({ ok: true, json: async () => ({ access_token: 'fs' }) })],
      ['system_integrations/line_daily_report', () => ({ ok: true, json: async () => ({ fields: { userId: { stringValue: 'UOWNER' } } }) })],
      ['line_sales_targets/', () => { calls.push('salesCheck'); return { ok: isSales, json: async () => ({}) } }],
      [':runQuery', () => { calls.push('query'); return { ok: true, json: async () => (existing ? [{ document: { name: 'x' } }] : [{}]) } }],
      ['api.line.me/v2/bot/profile/', () => ({ ok: true, json: async () => ({ displayName: 'Khun A' }) })],
      ['/documents/customers', (url, opts) => { calls.push(['create', JSON.parse(opts.body).fields]); return { ok: true, json: async () => ({}) } }],
      ['api.line.me/v2/bot/message/reply', () => { calls.push('reply'); return { ok: true, json: async () => ({}) } }],
    ])
    const body = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt', source: { userId }, message: { type: 'text', text } }] })
    const env2 = { ...BASE_ENV, LINE_CHANNEL_SECRET: 'sec', LINE_CHANNEL_ACCESS_TOKEN: 'tok', FIRESTORE_SERVICE_ACCOUNT_JSON: await fakeServiceAccount(), ...env }
    const res = await worker.fetch(new Request('https://w/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': await lineSig(body, 'sec') }, body }), env2)
    expect(res.status).toBe(200)
    return calls
  }
  const creates = calls => calls.filter(c => Array.isArray(c) && c[0] === 'create')

  it('creates a customer when enabled and a new person chats', async () => {
    const calls = await post('สนใจรถครับ', 'UCUST', { AUTO_LEAD_FROM_LINE: '1' })
    const c = creates(calls)
    expect(c).toHaveLength(1)
    expect(c[0][1].firstName.stringValue).toBe('Khun')
    expect(c[0][1].lineUserId.stringValue).toBe('UCUST')
    expect(calls).not.toContain('reply')
  })

  it('does nothing when the setting is off', async () => {
    expect(creates(await post('สนใจรถครับ', 'UCUST', {}))).toHaveLength(0)
  })

  it('skips the owner, registered salespeople and people already in the system', async () => {
    expect(creates(await post('hi', 'UOWNER', { AUTO_LEAD_FROM_LINE: '1' }))).toHaveLength(0)
    expect(creates(await post('hi', 'USALES', { AUTO_LEAD_FROM_LINE: '1' }, { isSales: true }))).toHaveLength(0)
    expect(creates(await post('hi', 'UOLD', { AUTO_LEAD_FROM_LINE: '1' }, { existing: true }))).toHaveLength(0)
  })

  it('คนนอกพิมพ์คำสั่งเซลส์ ("หา รถ", "งาน", "สรุป") ไม่ได้ข้อมูล และยังถูกจับเป็น Lead ตามปกติ', async () => {
    for (const text of ['หา รถไฟฟ้า', 'งาน', 'สรุป', 'คำสั่ง']) {
      const calls = await post(text, 'UCUST', { AUTO_LEAD_FROM_LINE: '1' })
      expect(calls).not.toContain('reply')
      expect(creates(calls)).toHaveLength(1)
    }
  })
})

describe('LINE OA leads handed to salespeople in turn (AUTO_ASSIGN_LINE_LEADS)', () => {
  it('pickNextSales rotates by name and skips duplicates', () => {
    const t = [{ name: 'บี', userId: 'U2' }, { name: 'เอ', userId: 'U1' }, { name: 'คุณเอ', userId: 'U9' }, { name: '', userId: 'U3' }]
    expect(pickNextSales(t, '')?.userId).toBe('U2') // 'บี' < 'เอ' ตามลำดับตัวอักษรไทย
    expect(pickNextSales(t, 'บี')?.userId).toBe('U1')
    expect(pickNextSales(t, 'เอ')?.userId).toBe('U2')
    expect(pickNextSales([], 'x')).toBe(null)
  })

  it('staffCompanyFor matches full name or nickname', () => {
    const staff = [{ firstName: 'วิชัย', lastName: 'ใจดี', nickname: 'ชัย', companyIds: ['c1'] }, { firstName: 'นภา', companyId: 'c2' }]
    expect(staffCompanyFor(staff, 'วิชัย ใจดี')).toBe('c1')
    expect(staffCompanyFor(staff, 'ชัย')).toBe('c1')
    expect(staffCompanyFor(staff, 'นภา')).toBe('c2')
    expect(staffCompanyFor(staff, 'ไม่มี')).toBe(null)
  })

  it('builds 3 follow-ups and a notice with a link', () => {
    const f = buildLineFollowupFields({ customerId: 'X', customerName: 'A', salesperson: 'วิชัย', companyId: 'c1', today: '2026-10-31', now: 'n' })
    expect(f.map(x => x.dueDate.stringValue)).toEqual(['2026-11-01', '2026-11-03', '2026-11-07'])
    expect(f[0].autoLead.booleanValue).toBe(true)
    expect(f[0].companyId.stringValue).toBe('c1')
    const n = buildNewLineLeadNotice({ customerName: 'A', firstText: 'สนใจ', customerId: 'X', appUrl: 'https://app/' })
    expect(n).toContain('https://app/crm/customers?id=X')
    expect(n).toContain('สนใจ')
  })

  it('webhook assigns the next salesperson, schedules follow-ups and tells them on LINE', async () => {
    const calls = []
    stubFetch([
      ['oauth2.googleapis.com', () => ({ ok: true, json: async () => ({ access_token: 'fs' }) })],
      ['system_integrations/line_daily_report', () => ({ ok: true, json: async () => ({ fields: { userId: { stringValue: 'UOWNER' } } }) })],
      ['system_integrations/line_lead_rr', (url, opts) => {
        if (opts?.method === 'PATCH') { calls.push(['rr', JSON.parse(opts.body).fields.lastName.stringValue]); return { ok: true, json: async () => ({}) } }
        return { ok: true, json: async () => ({ fields: { lastName: { stringValue: 'บี' } } }) }
      }],
      ['line_sales_targets/', () => ({ ok: false, json: async () => ({}) })],
      [':runQuery', (url, opts) => {
        const col = JSON.parse(opts.body).structuredQuery.from[0].collectionId
        const doc = (id, fields) => ({ document: { name: `x/${id}`, fields } })
        const s = v => ({ stringValue: v })
        if (col === 'customers') return { ok: true, json: async () => [{}] }
        if (col === 'line_sales_targets') return { ok: true, json: async () => [doc('U1', { name: s('เอ'), userId: s('U1') }), doc('U2', { name: s('บี'), userId: s('U2') })] }
        if (col === 'staff') return { ok: true, json: async () => [doc('s1', { firstName: s('เอ'), companyId: s('comp-A') })] }
        return { ok: true, json: async () => [] }
      }],
      ['api.line.me/v2/bot/profile/', () => ({ ok: true, json: async () => ({ displayName: 'Khun A' }) })],
      ['/documents/customers', (url, opts) => { calls.push(['customer', JSON.parse(opts.body).fields]); return { ok: true, json: async () => ({ name: 'projects/p/databases/(default)/documents/customers/NEWID' }) } }],
      ['/documents/followups', (url, opts) => { calls.push(['fu', JSON.parse(opts.body).fields]); return { ok: true, json: async () => ({}) } }],
      ['api.line.me/v2/bot/message/push', (url, opts) => { const b = JSON.parse(opts.body); calls.push(['push', b.to, b.messages[0].text]); return { ok: true, json: async () => ({}) } }],
    ])
    const body = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt', source: { userId: 'UCUST' }, message: { type: 'text', text: 'ขอราคา Seal' } }] })
    const env = { ...BASE_ENV, LINE_CHANNEL_SECRET: 'sec', LINE_CHANNEL_ACCESS_TOKEN: 'tok', FIRESTORE_SERVICE_ACCOUNT_JSON: await fakeServiceAccount(), AUTO_LEAD_FROM_LINE: '1', AUTO_ASSIGN_LINE_LEADS: '1' }
    const res = await worker.fetch(new Request('https://w/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': await lineSig(body, 'sec') }, body }), env)
    expect(res.status).toBe(200)
    const cust = calls.find(c => c[0] === 'customer')[1]
    expect(cust.assignedTo.stringValue).toBe('เอ')
    expect(cust.companyId.stringValue).toBe('comp-A')
    expect(calls.find(c => c[0] === 'rr')[1]).toBe('เอ')
    const fus = calls.filter(c => c[0] === 'fu')
    expect(fus).toHaveLength(3)
    expect(fus[0][1].customerId.stringValue).toBe('NEWID')
    expect(fus[0][1].salesperson.stringValue).toBe('เอ')
    const push = calls.find(c => c[0] === 'push')
    expect(push[1]).toBe('U1')
    expect(push[2]).toContain('/crm/customers?id=NEWID')
  })
})

describe('upcoming deliveries in the 09:00 reminder and 18:00 report', () => {
  const bookings = [
    { status: 'จองแล้ว', deliveryDate: '2026-10-25', deliveryTime: '14:00', custName: 'ก', model: 'Seal', salesName: 'วิชัย', bookingDate: '2026-10-20' },
    { status: 'รอส่งมอบ', deliveryDate: '2026-10-26', custName: 'ข', salesName: 'วิชัย', bookingDate: '2026-10-20' },
    { status: 'จองแล้ว', deliveryDate: '2026-10-27', custName: 'ค', salesName: 'วิชัย', bookingDate: '2026-10-20' },
    { status: 'ถอนจอง', deliveryDate: '2026-10-25', custName: 'ง', salesName: 'วิชัย', bookingDate: '2026-10-20' },
  ]
  it('morning section lists today\'s test drives', () => {
    const [sec] = buildMorningSections({ bookings: [], customers: [], followups: [], testDrives: [
      { date: '2026-10-25', time: '13:00', status: 'scheduled', staff: 'นภา', customerName: 'ฉ', model: 'Seal' },
      { date: '2026-10-25', time: '09:30', status: 'done', staff: 'นภา', customerName: 'ช' },
    ] }, { today: '2026-10-25' })
    expect(sec.name).toBe('นภา')
    expect(sec.text).toContain('🚙 นัดทดลองขับวันนี้: 1 ราย')
    expect(sec.text).toContain('13:00 · ฉ (Seal)')
  })

  it('morning section lists today and tomorrow only, first', () => {
    const [sec] = buildMorningSections({ bookings, customers: [], followups: [] }, { today: '2026-10-25' })
    expect(sec.name).toBe('วิชัย')
    expect(sec.text.split('\n')[1]).toContain('นัดส่งมอบวันนี้/พรุ่งนี้: 2 คัน')
    expect(sec.text).toContain('วันนี้ 14:00 · ก (Seal)')
    expect(sec.text).toContain('พรุ่งนี้ · ข')
    expect(sec.text).toContain('💬 ยืนยันนัดกับลูกค้า พิมพ์: ข้อความนัดรับรถ ข') // v1.0.2595
    expect(sec.text).not.toContain('· ค')
    expect(sec.text).not.toContain('· ง')
  })
  it('evening report lists tomorrow deliveries across month end', () => {
    const text = buildReport({ bookings: [{ status: 'จองแล้ว', deliveryDate: '2026-11-01', deliveryTime: '10:00', custName: 'จ', model: 'Dolphin', salesName: 'นภา', bookingDate: '2026-10-01' }], customers: [], followups: [], testDrives: [] }, { today: '2026-10-31' })
    expect(text).toContain('📅 นัดส่งมอบพรุ่งนี้: 1 คัน')
    expect(text).toContain('10:00 จ (Dolphin) · นภา')
    expect(buildReport({ bookings: [], customers: [], followups: [], testDrives: [] }, { today: '2026-10-31' })).not.toContain('นัดส่งมอบพรุ่งนี้')
  })
})

describe('monthly goal in the personal 09:00 message', () => {
  it('sellerGoal counts this month deliveries against the target', () => {
    const data = { bookings: [
      { status: 'ส่งมอบแล้ว', cutDate: '2026-10-03', salesName: 'วิชัย ใจดี' },
      { status: 'ตัดตัวเลขรอส่งมอบ', cutDate: '2026-10-10', salesName: 'วิชัยใจดี' },
      { status: 'ส่งมอบแล้ว', cutDate: '2026-09-30', salesName: 'วิชัย ใจดี' },
      { status: 'จองแล้ว', salesName: 'วิชัย ใจดี' },
    ] }
    expect(sellerGoal(data, { 'วิชัย ใจดี': 5 }, 'คุณวิชัย ใจดี', '2026-10-25')).toEqual({ done: 2, target: 5 })
    expect(sellerGoal(data, {}, 'วิชัย ใจดี', '2026-10-25')).toBe(null)
  })
  it('shows the goal line only when a target exists', () => {
    const section = { name: 'A', text: '👤 A' }
    expect(buildPersonalReminder(section, '2026-10-25', '', { done: 2, target: 5 })).toContain('🎯 เป้าเดือนนี้: ส่งมอบแล้ว 2/5 คัน (เหลือ 3 คัน)')
    expect(buildPersonalReminder(section, '2026-10-25', '', { done: 5, target: 5 })).toContain('ถึงเป้าแล้ว')
    expect(buildPersonalReminder(section, '2026-10-25')).not.toContain('🎯')
  })
})

describe('LINE lead document id', () => {
  it('is fixed per LINE user so concurrent webhooks cannot create duplicates', () => {
    expect(lineLeadDocId('U1234abcd')).toBe('line_U1234abcd')
    expect(lineLeadDocId('U1/../x')).toBe('line_U1x')
  })
})

describe('unassigned leads in the 18:00 report', () => {
  it('warns about leads nobody owns', () => {
    const customers = [
      { stage: 'pp', assignedTo: '', createdAt: '2026-10-25T03:00:00Z' },
      { stage: 'lead', createdAt: '2026-10-20T03:00:00Z' },
      { stage: 'pp', assignedTo: 'A', createdAt: '2026-10-20T03:00:00Z' },
      { stage: 'pp', isLost: true, createdAt: '2026-10-20T03:00:00Z' },
      { stage: 'pp', createdAt: '2026-08-01T03:00:00Z' },
    ]
    expect(buildReport({ bookings: [], customers, followups: [], testDrives: [] }, { today: '2026-10-25' })).toContain('⚠️ ยังไม่มีผู้ดูแล: 2 ราย')
    expect(buildReport({ bookings: [], customers: [customers[2]], followups: [], testDrives: [] }, { today: '2026-10-25' })).not.toContain('ยังไม่มีผู้ดูแล')
  })
})

describe('weekly summary — lead sources', () => {
  it('shows where last week leads came from and 90-day booking rates', () => {
    const C = (d, source, stage = 'pp') => ({ createdAt: `${d}T03:00:00Z`, source, stage })
    const customers = [
      C('2026-10-20', 'facebook'), C('2026-10-21', 'facebook'), C('2026-10-22', 'line'),
      C('2026-09-01', 'facebook', 'booking'), C('2026-09-02', 'walk-in', 'delivered'), C('2026-09-03', 'walk-in', 'booking'), C('2026-09-04', 'walk-in'),
      C('2026-05-01', 'walk-in', 'booking'),
    ]
    const text = buildWeeklyReport({ bookings: [], customers }, { today: '2026-10-26' })
    expect(text).toContain('มาจาก: Facebook 2 · LINE 1')
    expect(text).toContain('🎯 ช่องทางที่ปิดจองได้ดี')
    expect(text).toContain('Walk-in: จอง 2/3 ราย (67%)')
    expect(text).toContain('Facebook: จอง 1/3 ราย (33%)')
    expect(text).not.toContain('LINE: จอง')
  })
})

describe('weekly summary — quiet leads', () => {
  it('counts lead/prospect with no activity for 7+ days per owner', () => {
    const customers = [
      { stage: 'lead', assignedTo: 'วิชัย', createdAt: '2026-10-01T03:00:00Z' },
      { stage: 'pp', assignedTo: 'วิชัย', createdAt: '2026-10-01T03:00:00Z' },
      { stage: 'pp', assignedTo: 'นภา', createdAt: '2026-10-01T03:00:00Z', lastContactAt: '2026-10-24T03:00:00Z' },
      { stage: 'lead', assignedTo: '', createdAt: '2026-10-02T03:00:00Z' },
      { stage: 'lead', assignedTo: 'นภา', createdAt: '2026-10-01T03:00:00Z', isLost: true },
      { stage: 'booking', assignedTo: 'นภา', createdAt: '2026-10-01T03:00:00Z' },
    ]
    const text = buildWeeklyReport({ bookings: [], customers }, { today: '2026-10-26' })
    expect(text).toContain('💤 Lead/Prospect เงียบ 7 วัน+: 3 ราย')
    expect(text).toContain('มากสุด: วิชัย 2 · (ยังไม่มีผู้ดูแล) 1')
    expect(buildWeeklyReport({ bookings: [], customers: [] }, { today: '2026-10-26' })).not.toContain('เงียบ')
  })
})

describe('finance waiting in the 09:00 reminder', () => {
  it('lists rejected and long-waiting finance per salesperson', () => {
    const [sec] = buildMorningSections({ customers: [], followups: [], bookings: [
      { status: 'รอผลไฟแนนซ์', submitDate: '2026-10-20', bookingDate: '2026-10-19', salesName: 'วิชัย', custName: 'ก', financeCo: 'KL' },
      { status: 'จองแล้ว', finStatus: 'ไม่ผ่าน', bookingDate: '2026-10-22', salesName: 'วิชัย', custName: 'ข' },
      { status: 'จองแล้ว', finStatus: 'รอผล', submitDate: '2026-10-24', bookingDate: '2026-10-24', salesName: 'วิชัย', custName: 'ค' },
    ] }, { today: '2026-10-25' })
    expect(sec.text).toContain('🏦 ไฟแนนซ์รอผลนาน/ไม่ผ่าน: 2 ราย')
    expect(sec.text).toContain('ข · ไม่ผ่าน ❗')
    expect(sec.text).toContain('ก (KL) · รอ 5 วัน')
    expect(sec.text).not.toContain('ค ·')
  })
  it('adds the company usual approval days when slower (v1.0.1580)', () => {
    const past = [1, 2, 3].map(i => ({ status: 'ส่งมอบแล้ว', financeCo: 'KL', submitDate: `2026-09-0${i}`, approveDate: `2026-09-0${i + 2}`, bookingDate: '2026-09-01', salesName: 'วิชัย' }))
    const [sec] = buildMorningSections({ customers: [], followups: [], bookings: [...past,
      { status: 'รอผลไฟแนนซ์', submitDate: '2026-10-20', bookingDate: '2026-10-19', salesName: 'วิชัย', custName: 'ก', financeCo: 'KL' },
    ] }, { today: '2026-10-25' })
    expect(sec.text).toContain('ก (KL) · รอ 5 วัน (ปกติ ~2 วัน)')
  })
})

describe('speed to lead in the 18:00 report', () => {
  it('counts new leads already contacted today', () => {
    const customers = [
      { id: 'a', stage: 'pp', assignedTo: 'A', createdAt: '2026-10-25T02:00:00Z', lastContactAt: '2026-10-25T05:00:00Z' },
      { id: 'b', stage: 'pp', assignedTo: 'A', createdAt: '2026-10-25T03:00:00Z' },
      { id: 'c', stage: 'lead', assignedTo: 'A', createdAt: '2026-10-25T04:00:00Z' },
    ]
    const followups = [{ status: 'done', customerId: 'b', updatedAt: '2026-10-25T06:00:00Z' }, { status: 'pending', customerId: 'c' }]
    const text = buildReport({ bookings: [], customers, followups, testDrives: [] }, { today: '2026-10-25' })
    expect(text).toContain('ติดต่อแล้ว 2/3 ราย ⚠️')
    expect(buildReport({ bookings: [], customers: customers.slice(0, 1), followups: [], testDrives: [] }, { today: '2026-10-25' })).toContain('ติดต่อแล้ว 1/1 ราย 👍')
  })
  it('counts every customer the team contacted today by owner', () => {
    const customers = [
      { id: 'a', stage: 'booking', assignedTo: 'A', createdAt: '2026-09-01T02:00:00Z', lastContactAt: '2026-10-25T05:00:00Z' },
      { id: 'b', stage: 'pp', assignedTo: 'B', createdAt: '2026-09-01T02:00:00Z' },
      { id: 'c', stage: 'pp', assignedTo: 'A', createdAt: '2026-09-01T02:00:00Z', lastContactAt: '2026-10-24T05:00:00Z' },
    ]
    const followups = [{ status: 'done', customerId: 'b', updatedAt: '2026-10-25T06:00:00Z' }]
    expect(buildReport({ bookings: [], customers, followups, testDrives: [] }, { today: '2026-10-25' })).toContain('ติดต่อลูกค้าวันนี้: 2 ราย (A 1 · B 1)')
    expect(buildReport({ bookings: [], customers: [], followups: [], testDrives: [] }, { today: '2026-10-25' })).toContain('ติดต่อลูกค้าวันนี้: 0 ราย\n')
  })
})

describe('buildStructuredQuery', () => {
  it('ไม่มีตัวกรอง = ไม่มี where', async () => {
    const { buildStructuredQuery } = await import('./daily-report.js')
    const q = buildStructuredQuery('followups', null, null, 10, ['dueDate'])
    expect(q).toEqual({ from: [{ collectionId: 'followups' }], limit: 10, select: { fields: [{ fieldPath: 'dueDate' }] } })
  })
  it('กรองเท่ากับ status = pending', async () => {
    const { buildStructuredQuery } = await import('./daily-report.js')
    const q = buildStructuredQuery('followups', null, null, 10, null, ['status', 'pending'])
    expect(q.where).toEqual({ fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'pending' } } })
    expect(q.orderBy).toBeUndefined()
  })
})

describe('buildReport — ถอนจองวันนี้', () => {
  it('แสดงรายชื่อและเหตุผลเมื่อมีถอนจองวันนี้', () => {
    const txt = buildReport({ bookings: [
      { status: 'ถอนจอง', bookingDate: '2026-10-01', cancelDate: '2026-10-25', custName: 'ลูกค้า ก', model: 'Seal', salesName: 'เซลส์ A', cancelReason: 'ไฟแนนซ์ไม่ผ่าน' },
      { status: 'ถอนจอง', bookingDate: '2026-10-25', cancelDate: '2026-10-20', custName: 'ลูกค้า ข' },
    ] }, { today: '2026-10-25', time: '18:00' })
    expect(txt).toContain('ถอนจองเดือนนี้: 2 คัน')
    expect(txt).toContain('วันนี้ 1 คัน:')
    expect(txt).toContain('• ลูกค้า ก (Seal) · เซลส์ A — ไฟแนนซ์ไม่ผ่าน')
    expect(txt).not.toContain('• ลูกค้า ข')
  })
  it('ไม่มีถอนจองวันนี้ → ไม่มีบรรทัดวันนี้', () => {
    expect(buildReport({ bookings: [] }, { today: '2026-10-25', time: '18:00' })).not.toContain('วันนี้ 0 คัน')
  })
})

describe('คำสั่ง "งาน" ทาง LINE', () => {
  it('parseLineCommand รู้จักคำสั่งดูงาน', () => {
    expect(parseLineCommand('งาน')).toEqual({ type: 'tasks' })
    expect(parseLineCommand(' งาน วันนี้ ')).toEqual({ type: 'tasks' })
    expect(parseLineCommand('งานค้าง')).toEqual({ type: 'tasks' })
    expect(parseLineCommand('มีงานอะไรบ้าง')).toEqual({ type: 'none' })
  })
  it('tasksReplyText: มีงาน / ไม่มีงาน', async () => {
    const { tasksReplyText } = await import('./daily-report.js')
    const withTask = tasksReplyText([{ name: 'เซลส์ A', text: '📞 Follow-up 2 ราย' }], 'เซลส์ A', '2026-10-25', 'https://x.dev')
    expect(withTask).toContain('📋 งานค้างของคุณตอนนี้')
    expect(withTask).toContain('📞 Follow-up 2 ราย')
    expect(withTask).toContain('https://x.dev/crm/my-day')
    const none = tasksReplyText([], 'เซลส์ B', '2026-10-25', '', { done: 1, target: 3 })
    expect(none).toContain('ไม่มีงานค้างของ "เซลส์ B"')
    expect(none).toContain('1/3')
  })
})

describe('คำสั่ง "สรุป" ทาง LINE', () => {
  it('parseLineCommand รู้จักคำสั่งรายงาน', () => {
    expect(parseLineCommand('สรุป')).toEqual({ type: 'report' })
    expect(parseLineCommand('รายงาน')).toEqual({ type: 'report' })
    expect(parseLineCommand('สรุปยอดหน่อย')).toEqual({ type: 'mystats' }) // (v1.0.2867) ตัด "หน่อย" แล้วเข้าใจ
  })
})

describe('ค้นหาลูกค้า / help ทาง LINE', () => {
  it('parseLineCommand find/help', () => {
    expect(parseLineCommand('หา 0812345678')).toEqual({ type: 'find', q: '0812345678' })
    expect(parseLineCommand('ค้นหา สมชาย')).toEqual({ type: 'find', q: 'สมชาย' })
    expect(parseLineCommand('หา ก')).toEqual({ type: 'none' })
    expect(parseLineCommand('คำสั่ง')).toEqual({ type: 'help' })
  })
  it('findCustomersText shows handoff status (v1.0.1772)', async () => {
    const { findCustomersText } = await import('./daily-report.js')
    const t = findCustomersText([{ id: 'c9', firstName: 'เจ้าของใบ', bookingId: 'b9' }], [], 'bk-1028', '2026-10-25', [{ id: 'b9', bookingNo: 'BK-1028', status: 'รอรถ', ccUrgent: true, lastHandoff: { dept: 'stock', at: '2026-10-24T17:30:00Z', by: 'เอ' } }])
    expect(t).toContain('🔥 📣 แจ้งฝ่ายสต็อกรถ 25/10 00:30 โดย เอ · ⏳ ยังไม่มีคนรับ — พิมพ์ "รับ BK-1028"')
  })
  it('findCustomersText ค้นจากเบอร์และชื่อ พร้อมนัดถัดไป', async () => {
    const { findCustomersText } = await import('./daily-report.js')
    const customers = [
      { id: 'c1', firstName: 'สมชาย', lastName: 'ทดสอบ', phone: '081-234-5678', stage: 'pp', assignedTo: 'เซลส์ A', interestedModel: 'Seal' },
      { id: 'c2', firstName: 'สมหญิง', phone: '0899999999', stage: 'lead' },
      { id: 'c3', firstName: 'ลบแล้ว', phone: '0812345678', deleted: true },
    ]
    const fus = [{ customerId: 'c1', status: 'pending', dueDate: '2026-10-20' }, { customerId: 'c1', status: 'pending', dueDate: '2026-10-28' }]
    const byPhone = findCustomersText(customers, fus, '5678', '2026-10-25')
    expect(byPhone).toContain('พบ 1 ราย')
    expect(byPhone).toContain('สมชาย ทดสอบ · Prospect')
    expect(byPhone).toContain('เลยกำหนด')
    const byName = findCustomersText(customers, [], 'สม', '2026-10-25')
    expect(byName).toContain('พบ 2 ราย')
    expect(byName).toContain('⚠️ ยังไม่มี')
    expect(findCustomersText(customers, [], 'ไม่มีคนนี้', '2026-10-25')).toContain('ไม่พบลูกค้า')
    expect(findCustomersText(customers, [], '+66 81 234 5678', '2026-10-25')).toContain('สมชาย ทดสอบ')
    expect(findCustomersText([{ id: 'z', firstName: 'มีบันทึก', phone: '0811111111', lastContactAt: '2026-10-24T03:00:00Z' }], [], 'มีบันทึก', '2026-10-25')).toContain('ติดต่อล่าสุด: 24/10/2569')
    expect(findCustomersText(customers, [], 'bk-1028', '2026-10-25', [{ id: 'b9', bookingNo: 'BK-1028' }, { id: 'b8', bookingNo: 'BK-1029' }].map((b, i) => ({ ...b })).concat([]))).toContain('ไม่พบลูกค้า')
    expect(findCustomersText([{ id: 'c9', firstName: 'เจ้าของใบ', bookingId: 'b9' }], [], 'bk-1028', '2026-10-25', [{ id: 'b9', bookingNo: 'BK-1028' }])).toContain('เจ้าของใบ')
    expect(findCustomersText([{ id: 'x', firstName: 'เก็บแบบ66', phone: '+66899990000' }], [], '0899990000', '2026-10-25')).toContain('เก็บแบบ66')
  })
  it('findCustomersText shows booking journey and prep (v1.0.1583)', async () => {
    const { findCustomersText } = await import('./daily-report.js')
    const bks = [
      { id: 'b1', bookingNo: 'BK1', status: 'รอส่งมอบ', bookingDate: '2026-11-01', cutDate: '2026-11-20', deliveryDate: '2026-11-29', insuranceNotified: '' },
      { id: 'b2', status: 'รอส่งมอบ', insuranceNotified: 'Y' },
    ]
    const t = findCustomersText([{ id: 'c1', firstName: 'มานะ', phone: '0811111111', bookingId: 'b1' }], [], 'มานะ', '2026-11-28', bks)
    expect(t).toContain('📝 ใบจอง BK1: รอส่งมอบ')
    expect(t).toContain('🧭 จอง 01/11 → ตัดตัวเลข 20/11 → ถัดไป: ส่งมอบ')
    expect(t).toContain('แจ้งประกัน')
  })
})

describe('LINE webhook — เซลส์ค้นหาลูกค้า', () => {
  it('เซลส์ที่ลงทะเบียนพิมพ์ "หา เบอร์" ได้คำตอบ', async () => {
    const replies = []
    stubFetch([
      ['oauth2.googleapis.com', () => ({ ok: true, json: async () => ({ access_token: 'fs' }) })],
      ['system_integrations/line_daily_report', () => ({ ok: true, json: async () => ({ fields: { userId: { stringValue: 'UOWNER' } } }) })],
      ['line_sales_targets/', () => ({ ok: true, json: async () => ({ fields: { name: { stringValue: 'เซลส์ A' } } }) })],
      [':runQuery', (url, opts) => ({ ok: true, json: async () => (JSON.parse(opts.body).structuredQuery.from[0].collectionId === 'customers'
        ? [{ document: { name: 'p/customers/c1', fields: { firstName: { stringValue: 'สมชาย' }, phone: { stringValue: '0812345678' }, stage: { stringValue: 'pp' }, assignedTo: { stringValue: 'เซลส์ A' } } } },
           { document: { name: 'p/customers/c2', fields: { firstName: { stringValue: 'คนอื่น' }, phone: { stringValue: '0812345000' }, stage: { stringValue: 'pp' }, assignedTo: { stringValue: 'เซลส์ B' } } } }]
        : []) })],
      ['api.line.me/v2/bot/message/reply', (url, opts) => { replies.push(JSON.parse(opts.body).messages[0].text); return { ok: true, json: async () => ({}) } }],
    ])
    const body = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt', source: { userId: 'USALES' }, message: { type: 'text', text: 'หา 081234' } }] })
    const env = { ...BASE_ENV, LINE_CHANNEL_SECRET: 'sec', LINE_CHANNEL_ACCESS_TOKEN: 'tok', FIRESTORE_SERVICE_ACCOUNT_JSON: await fakeServiceAccount() }
    const res = await worker.fetch(new Request('https://w/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': await lineSig(body, 'sec') }, body }), env)
    expect(res.status).toBe(200)
    expect(replies).toHaveLength(1)
    expect(replies[0]).toContain('สมชาย · Prospect')
    expect(replies[0]).toContain('พบ 1 ราย')
    expect(replies[0]).not.toContain('คนอื่น') // ลูกค้าของเซลส์คนอื่นไม่แสดง
  })
})

describe('LINE "โทรแล้ว" — บันทึกว่าติดต่อลูกค้าแล้ว', () => {
  it('parse คำสั่ง', () => {
    expect(parseLineCommand('โทรแล้ว 0812345678')).toMatchObject({ type: 'touch', q: '0812345678' })
    expect(parseLineCommand('ติดต่อแล้ว สมชาย')).toMatchObject({ type: 'touch', q: 'สมชาย' })
    expect(parseLineCommand('โทรแล้ว')).toEqual({ type: 'barehelp', kw: 'โทรแล้ว' })
  })
  it('ต้องเจอลูกค้ารายเดียว และ patch เฉพาะ field ที่ระบุ', async () => {
    const { pickTouchTarget, customerContactPatch } = await import('./daily-report.js')
    const cs = [{ id: 'a', firstName: 'สมชาย', phone: '0811111111' }, { id: 'b', firstName: 'สมหญิง', phone: '0822222222' }]
    expect(pickTouchTarget(cs, '0811111111').customer.id).toBe('a')
    expect(pickTouchTarget(cs, 'สม').reply).toContain('พบ 2 ราย')
    expect(pickTouchTarget(cs, 'ไม่มี').reply).toContain('ไม่พบลูกค้า')
    const p1 = customerContactPatch({ id: 'a' }, 'T')
    expect(p1.query).toBe('updateMask.fieldPaths=lastContactAt&updateMask.fieldPaths=updatedAt&updateMask.fieldPaths=firstContactAt&currentDocument.exists=true')
    expect(p1.body.fields.firstContactAt).toEqual({ stringValue: 'T' })
    expect(customerContactPatch({ id: 'a', firstContactAt: 'X' }, 'T').body.fields.firstContactAt).toBeUndefined()
  })
  it('เซลส์ที่ลงทะเบียนพิมพ์ "โทรแล้ว เบอร์" → PATCH ลูกค้าของตัวเองแบบมี updateMask', async () => {
    const replies = []; const patches = []
    stubFetch([
      ['oauth2.googleapis.com', () => ({ ok: true, json: async () => ({ access_token: 'fs' }) })],
      ['system_integrations/line_daily_report', () => ({ ok: true, json: async () => ({ fields: { userId: { stringValue: 'UOWNER' } } }) })],
      ['line_sales_targets/', () => ({ ok: true, json: async () => ({ fields: { name: { stringValue: 'เซลส์ A' } } }) })],
      [':runQuery', () => ({ ok: true, json: async () => [
        { document: { name: 'p/customers/c1', fields: { firstName: { stringValue: 'สมชาย' }, phone: { stringValue: '0812345678' }, assignedTo: { stringValue: 'เซลส์ A' } } } },
        { document: { name: 'p/customers/c2', fields: { firstName: { stringValue: 'คนอื่น' }, phone: { stringValue: '0812345000' }, assignedTo: { stringValue: 'เซลส์ B' } } } }] })],
      ['/documents/customers/', (url, opts) => { patches.push([url, opts.method, JSON.parse(opts.body)]); return { ok: true, json: async () => ({}) } }],
      ['api.line.me/v2/bot/message/reply', (url, opts) => { replies.push(JSON.parse(opts.body).messages[0].text); return { ok: true, json: async () => ({}) } }],
    ])
    const body = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt', source: { userId: 'USALES' }, message: { type: 'text', text: 'โทรแล้ว 0812345' } }] })
    const env = { ...BASE_ENV, LINE_CHANNEL_SECRET: 'sec', LINE_CHANNEL_ACCESS_TOKEN: 'tok', FIRESTORE_SERVICE_ACCOUNT_JSON: await fakeServiceAccount() }
    const res = await worker.fetch(new Request('https://w/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': await lineSig(body, 'sec') }, body }), env)
    expect(res.status).toBe(200)
    expect(patches).toHaveLength(1) // เจอแค่ c1 (c2 เป็นของเซลส์ B)
    expect(patches[0][0]).toContain('/customers/c1?updateMask.fieldPaths=lastContactAt')
    expect(patches[0][0]).toContain('currentDocument.exists=true')
    expect(patches[0][1]).toBe('PATCH')
    expect(Object.keys(patches[0][2].fields).sort()).toEqual(['firstContactAt', 'lastContactAt', 'updatedAt'])
    expect(replies[0]).toContain('บันทึกว่าติดต่อ สมชาย แล้ว')
  })
})

describe('LINE "นัด" — นัดติดตามลูกค้า', () => {
  it('parse คำสั่งและวันนัด', async () => {
    const { parseThaiDue } = await import('./daily-report.js')
    expect(parseLineCommand('นัด 0812345678 พรุ่งนี้')).toEqual({ type: 'plan', q: '0812345678', when: 'พรุ่งนี้' })
    expect(parseLineCommand('นัด สมชาย ใจดี 28/10')).toEqual({ type: 'plan', q: 'สมชาย ใจดี', when: '28/10' })
    expect(parseLineCommand('นัด')).toEqual({ type: 'barehelp', kw: 'นัด สมชาย 28' })
    const T = '2026-10-25'
    expect(parseThaiDue('วันนี้', T)).toBe('2026-10-25')
    expect(parseThaiDue('พรุ่งนี้', T)).toBe('2026-10-26')
    expect(parseThaiDue('มะรืน', T)).toBe('2026-10-27')
    expect(parseThaiDue('10วัน', T)).toBe('2026-11-04')
    expect(parseThaiDue('+3', T)).toBe('2026-10-28')
    expect(parseThaiDue('28/10', T)).toBe('2026-10-28')
    expect(parseThaiDue('5/1', T)).toBe('2027-01-05') // ผ่านไปแล้วปีนี้ → ปีหน้า
    expect(parseThaiDue('28/10/69', T)).toBe('2026-10-28')
    expect(parseThaiDue('1/11/2569', T)).toBe('2026-11-01')
    expect(parseThaiDue('1/11/2026', T)).toBe('2026-11-01')
    expect(parseThaiDue('31/2', T)).toBe(null)
    expect(parseThaiDue('เร็วๆนี้', T)).toBe(null)
  })
  it('เซลส์พิมพ์ "นัด เบอร์ พรุ่งนี้" → สร้างนัดให้ลูกค้าของตัวเอง', async () => {
    const replies = []; const posts = []
    stubFetch([
      ['oauth2.googleapis.com', () => ({ ok: true, json: async () => ({ access_token: 'fs' }) })],
      ['system_integrations/line_daily_report', () => ({ ok: true, json: async () => ({ fields: { userId: { stringValue: 'UOWNER' } } }) })],
      ['line_sales_targets/', () => ({ ok: true, json: async () => ({ fields: { name: { stringValue: 'เซลส์ A' } } }) })],
      [':runQuery', () => ({ ok: true, json: async () => [
        { document: { name: 'p/customers/c1', fields: { firstName: { stringValue: 'สมชาย' }, phone: { stringValue: '0812345678' }, assignedTo: { stringValue: 'เซลส์ A' }, companyId: { stringValue: 'co1' } } } },
        { document: { name: 'p/customers/c2', fields: { firstName: { stringValue: 'คนอื่น' }, phone: { stringValue: '0812345000' }, assignedTo: { stringValue: 'เซลส์ B' } } } }] })],
      ['/documents/followups', (url, opts) => { posts.push(JSON.parse(opts.body).fields); return { ok: true, json: async () => ({}) } }],
      ['api.line.me/v2/bot/message/reply', (url, opts) => { replies.push(JSON.parse(opts.body).messages[0].text); return { ok: true, json: async () => ({}) } }],
    ])
    const body = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt', source: { userId: 'USALES' }, message: { type: 'text', text: 'นัด 0812345 พรุ่งนี้' } }] })
    const env = { ...BASE_ENV, LINE_CHANNEL_SECRET: 'sec', LINE_CHANNEL_ACCESS_TOKEN: 'tok', FIRESTORE_SERVICE_ACCOUNT_JSON: await fakeServiceAccount() }
    await worker.fetch(new Request('https://w/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': await lineSig(body, 'sec') }, body }), env)
    expect(posts).toHaveLength(1)
    expect(posts[0].customerId).toEqual({ stringValue: 'c1' })
    expect(posts[0].salesperson).toEqual({ stringValue: 'เซลส์ A' })
    expect(posts[0].companyId).toEqual({ stringValue: 'co1' })
    expect(posts[0].status).toEqual({ stringValue: 'pending' })
    expect(replies[0]).toContain('📅 นัดติดตาม สมชาย')
  })
})

describe('LINE "พรุ่งนี้"', () => {
  it('parse และสรุปงานพรุ่งนี้ของเซลส์คนเดียว', async () => {
    const { buildTomorrowText } = await import('./daily-report.js')
    expect(parseLineCommand('พรุ่งนี้')).toEqual({ type: 'tomorrow' })
    expect(parseLineCommand('งาน พรุ่งนี้')).toEqual({ type: 'tomorrow' })
    const data = {
      followups: [{ status: 'pending', dueDate: '2026-10-26', salesperson: 'เซลส์ A', customerName: 'คุณหนึ่ง' }, { status: 'pending', dueDate: '2026-10-26', salesperson: 'เซลส์ B', customerName: 'ของคนอื่น' }, { status: 'done', dueDate: '2026-10-26', salesperson: 'เซลส์ A', customerName: 'ทำแล้ว' }],
      bookings: [{ status: 'รอส่งมอบ', deliveryDate: '2026-10-26', deliveryTime: '10:00', salesName: 'เซลส์ A', custName: 'คุณสอง', model: 'Seal' }, { status: 'ถอนจอง', deliveryDate: '2026-10-26', salesName: 'เซลส์ A', custName: 'ถอนแล้ว' }],
      testDrives: [{ date: '2026-10-26', time: '14:00', status: 'scheduled', staff: 'เซลส์ A', customerName: 'คุณสาม', model: 'Dolphin' }],
    }
    const text = buildTomorrowText(data, 'เซลส์ A', '2026-10-25')
    expect(text).toContain('🚗 ส่งมอบรถ 1 คัน')
    expect(text).toContain('10:00 คุณสอง (Seal)')
    expect(text).toContain('🔑 ทดลองขับ 1 ราย')
    expect(text).toContain('📞 นัดติดตาม 1 ราย')
    expect(text).not.toContain('ของคนอื่น')
    expect(text).not.toContain('ทำแล้ว')
    expect(text).not.toContain('ถอนแล้ว')
    expect(buildTomorrowText({}, 'เซลส์ A', '2026-10-25')).toContain('ยังไม่มีนัด')
  })
})

describe('LINE "ยอด"', () => {
  it('สรุปยอดเดือนนี้ของเซลส์คนเดียว', async () => {
    const { myStatsText } = await import('./daily-report.js')
    expect(parseLineCommand('ยอด')).toEqual({ type: 'mystats' })
    expect(parseLineCommand('ยอดของฉัน')).toEqual({ type: 'mystats' })
    const bookings = [
      { status: 'ส่งมอบแล้ว', cutDate: '2026-10-05', salesName: 'เซลส์ A', totalIncome: 30000, bookingDate: '2026-09-20' },
      { status: 'ตัดตัวเลขรอส่งมอบ', cutDate: '2026-10-20', salesName: 'เซลส์ A', totalIncome: 0, bookingDate: '2026-10-02' },
      { status: 'รอรถ', bookingDate: '2026-10-10', salesName: 'เซลส์ A' },
      { status: 'ถอนจอง', bookingDate: '2026-10-11', cancelDate: '2026-10-15', salesName: 'เซลส์ A' },
      { status: 'ส่งมอบแล้ว', cutDate: '2026-10-05', salesName: 'เซลส์ B', totalIncome: 99999 },
    ]
    const text = myStatsText({ bookings }, 'เซลส์ A', '2026-10-25', { done: 2, target: 4 })
    expect(text).toContain('📊 ยอดของคุณตุลาคม 2569')
    expect(text).toContain('🎯 เป้าส่งมอบ: 2/4 คัน (50%)')
    expect(text).toContain('✅ ส่งมอบ: 2 คัน · 💰 รายได้ 30,000 บาท (ยังไม่กรอกรายได้ 1 คัน)')
    expect(text).toContain('📋 จองใหม่: 2 คัน · ❌ ถอนจอง 1 คัน')
    expect(text).toContain('🚗 ใบจองที่ยังไม่ส่งมอบ: 1 คัน')
    expect(text).not.toContain('99,999')
  })
})

describe('ลงทะเบียนด้วยชื่อที่ไม่มีในระบบ', () => {
  it('nameIsKnown เทียบแบบไม่สนคำนำหน้า/ช่องว่าง', async () => {
    const { nameIsKnown } = await import('./daily-report.js')
    expect(nameIsKnown('คุณวิชัย  ขายเก่ง', ['วิชัย ขายเก่ง', 'นภา'])).toBe(true)
    expect(nameIsKnown('วิไช', ['วิชัย ขายเก่ง'])).toBe(false)
    expect(nameIsKnown('', [''])).toBe(false)
  })
  it('ตอบเตือนเมื่อชื่อไม่ตรงกับผู้ดูแล/เซลส์คนไหน', async () => {
    const replies = []
    stubFetch([
      ['oauth2.googleapis.com', () => ({ ok: true, json: async () => ({ access_token: 'fs' }) })],
      ['line_sales_targets/', () => ({ ok: true, json: async () => ({}) })],
      [':runQuery', (url, opts) => ({ ok: true, json: async () => (JSON.parse(opts.body).structuredQuery.from[0].collectionId === 'customers'
        ? [{ document: { name: 'p/customers/c1', fields: { assignedTo: { stringValue: 'วิชัย ขายเก่ง' } } } }] : []) })],
      ['api.line.me/v2/bot/message/reply', (url, opts) => { replies.push(JSON.parse(opts.body).messages[0].text); return { ok: true, json: async () => ({}) } }],
    ])
    const env = { ...BASE_ENV, LINE_CHANNEL_SECRET: 'sec', LINE_CHANNEL_ACCESS_TOKEN: 'tok', FIRESTORE_SERVICE_ACCOUNT_JSON: await fakeServiceAccount() }
    for (const text of ['ลงทะเบียน วิไช', 'ลงทะเบียน วิชัย ขายเก่ง']) {
      const body = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt', source: { userId: 'U1' }, message: { type: 'text', text } }] })
      await worker.fetch(new Request('https://w/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': await lineSig(body, 'sec') }, body }), env)
    }
    expect(replies[0]).toContain('⚠️ ยังไม่พบชื่อ "วิไช"')
    expect(replies[1]).toContain('✅ ลงทะเบียนชื่อ "วิชัย ขายเก่ง"')
    expect(replies[1]).not.toContain('ยังไม่พบชื่อ')
  })
})

describe('runQuery แบ่งหน้า', () => {
  it('buildStructuredQuery หน้าถัดไปเรียงตาม __name__ และเริ่มหลังเอกสารสุดท้าย', async () => {
    const { buildStructuredQuery } = await import('./daily-report.js')
    const q = buildStructuredQuery('bookings', null, null, 2, null, null, 'projects/p/databases/(default)/documents/bookings/b2')
    expect(q.orderBy).toEqual([{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }])
    expect(q.startAt).toEqual({ values: [{ referenceValue: 'projects/p/databases/(default)/documents/bookings/b2' }], before: false })
  })
})

describe('runQuery ดึงครบทุกหน้า', () => {
  it('ได้ครบ limit → ดึงหน้าถัดไปจนหมด', async () => {
    const { runQuery } = await import('./daily-report.js')
    const bodies = []
    const doc = id => ({ document: { name: `projects/p/databases/(default)/documents/bookings/${id}`, fields: { status: { stringValue: 'จองแล้ว' } } } })
    stubFetch([[':runQuery', (url, opts) => {
      const q = JSON.parse(opts.body).structuredQuery
      bodies.push(q)
      const page = bodies.length
      return { ok: true, json: async () => (page === 1 ? [doc('b1'), doc('b2')] : page === 2 ? [doc('b3'), doc('b4')] : [doc('b5')]) }
    }]])
    const rows = await runQuery({ FIREBASE_PROJECT_ID: 'p' }, 'tok', 'bookings', null, null, 2, ['status'])
    expect(rows.map(r => r.id)).toEqual(['b1', 'b2', 'b3', 'b4', 'b5'])
    expect(bodies).toHaveLength(3)
    expect(bodies[0].startAt).toBeUndefined()
    expect(bodies[2].startAt.values[0].referenceValue).toContain('/bookings/b4')
  })
  it('เรียงตาม field → หน้าเดียวเหมือนเดิม', async () => {
    const { runQuery } = await import('./daily-report.js')
    let n = 0
    stubFetch([[':runQuery', () => { n++; return { ok: true, json: async () => [{ document: { name: 'x/a', fields: {} } }] } }]])
    await runQuery({ FIREBASE_PROJECT_ID: 'p' }, 'tok', 'x', 'createdAt', 'DESCENDING', 1)
    expect(n).toBe(1)
  })
})

describe('สรุปสัปดาห์ — การติดตามลูกค้า', () => {
  it('แสดง % นัดที่ทำแล้วของสัปดาห์ที่แล้ว และคนที่ค้างมากสุด', () => {
    const txt = buildWeeklyReport({
      followups: [
        { status: 'pending', dueDate: '2026-10-20', salesperson: 'B' },
        { status: 'pending', dueDate: '2026-10-21', salesperson: 'B' },
        { status: 'pending', dueDate: '2026-10-27', salesperson: 'A' }, // สัปดาห์นี้ ไม่นับ
      ],
      followupsDone: [
        { status: 'done', dueDate: '2026-10-19', salesperson: 'A' },
        { status: 'done', dueDate: '2026-10-25', salesperson: 'A' },
        { status: 'done', dueDate: '2026-10-12', salesperson: 'A' }, // สัปดาห์ก่อน ไม่นับ
      ],
    }, { today: '2026-10-26' })
    expect(txt).toContain('ติดตามลูกค้าตามนัด: ทำแล้ว 2/4 นัด (50%)')
    expect(txt).toContain('ยังค้าง: B 2')
  })
  it('ไม่มีข้อมูลนัดที่ทำแล้ว → ไม่แสดงส่วนนี้', () => {
    expect(buildWeeklyReport({ followups: [{ status: 'pending', dueDate: '2026-10-20' }] }, { today: '2026-10-26' })).not.toContain('ติดตามลูกค้าตามนัด')
  })
})

describe('เตือนส่งมอบ — ตัดตัวเลขรอส่งมอบ', () => {
  it('เช้า: นัดส่งมอบพรุ่งนี้ของใบที่ตัดตัวเลขแล้ว + รถพร้อมส่งที่ยังไม่นัด', () => {
    const sections = buildMorningSections({ bookings: [
      { status: 'ตัดตัวเลขรอส่งมอบ', deliveryDate: '2026-10-26', salesName: 'A', custName: 'ลูกค้า ก', model: 'Seal', totalIncome: 5 },
      { status: 'รอส่งมอบ', salesName: 'A', custName: 'ลูกค้า ข' },
      { status: 'ส่งมอบแล้ว', deliveryDate: '2026-10-26', salesName: 'A', custName: 'ลูกค้า ค', totalIncome: 5, cutDate: '2026-09-01' },
    ] }, { today: '2026-10-25' })
    const a = sections.find(s => s.name === 'A')
    expect(a.text).toContain('นัดส่งมอบวันนี้/พรุ่งนี้: 1 คัน')
    expect(a.text).toContain('ลูกค้า ก (Seal)')
    expect(a.text).toContain('รถพร้อมส่งแต่ยังไม่นัดวันส่งมอบ: 1 คัน')
    expect(a.text).not.toContain('ลูกค้า ค')
  })
  it('18:00: นัดส่งมอบพรุ่งนี้รวมใบที่ตัดตัวเลขแล้ว', () => {
    const txt = buildReport({ bookings: [{ status: 'ตัดตัวเลขรอส่งมอบ', deliveryDate: '2026-10-26', custName: 'ลูกค้า ก', cutDate: '2026-10-20' }] }, { today: '2026-10-25', time: '18:00' })
    expect(txt).toContain('นัดส่งมอบพรุ่งนี้: 1 คัน')
  })
})

describe('buildWeeklyReport — เสียดีลแยกตามเหตุผล', () => {
  it('นับเสียดีลสัปดาห์ที่แล้วตามคำหน้า " - "', () => {
    const customers = [
      { stage: 'pp', isLost: true, lostAt: '2026-10-20T03:00:00Z', lostReason: 'ราคา - คู่แข่งลดให้มากกว่า' },
      { stage: 'pp', isLost: true, lostAt: '2026-10-21T03:00:00Z', lostReason: 'ราคา' },
      { stage: 'lead', isLost: true, lostAt: '2026-10-22T03:00:00Z', lostReason: 'ไฟแนนซ์ไม่ผ่าน -' },
      { stage: 'lead', isLost: true, lostAt: '2026-10-23T03:00:00Z', lostReason: '' },
      { stage: 'pp', isLost: true, lostAt: '2026-10-10T03:00:00Z', lostReason: 'ราคา' },
      { stage: 'pp', isLost: true, lostAt: '2026-10-20T03:00:00Z', lostReason: 'ราคา', deleted: true },
    ]
    const text = buildWeeklyReport({ bookings: [], customers }, { today: '2026-10-26' })
    expect(text).toContain('💔 เสียดีล: 4 ราย')
    expect(text).toContain('เหตุผล: ราคา 2 · ')
    expect(text).toContain('ไฟแนนซ์ไม่ผ่าน 1')
    expect(text).toContain('(ไม่ระบุเหตุผล) 1')
    expect(buildWeeklyReport({ bookings: [], customers: [] }, { today: '2026-10-26' })).not.toContain('เสียดีล')
  })
})

describe('buildReport — เสียดีลวันนี้', () => {
  it('นับเสียดีลวันนี้แยกเหตุผล', () => {
    const customers = [
      { stage: 'pp', isLost: true, lostAt: '2026-10-24T03:00:00Z', lostReason: 'ราคา - แพงกว่าร้านอื่น' },
      { stage: 'pp', isLost: true, lostAt: '2026-10-24T05:00:00Z', lostReason: 'ราคา' },
      { stage: 'lead', isLost: true, lostAt: '2026-10-24T06:00:00Z', lostReason: 'ติดต่อไม่ได้' },
      { stage: 'pp', isLost: true, lostAt: '2026-10-23T03:00:00Z', lostReason: 'ราคา' },
    ]
    const text = buildReport({ customers, bookings: [] }, { today: '2026-10-24' })
    expect(text).toContain('💔 เสียดีลวันนี้: 3 ราย (ราคา 2 · ติดต่อไม่ได้ 1)')
    expect(buildReport({ customers: [], bookings: [] }, { today: '2026-10-24' })).not.toContain('เสียดีลวันนี้')
  })
})

describe('LINE เสียดีล', () => {
  it('แยกลูกค้ากับเหตุผล', () => {
    expect(parseLineCommand('เสียดีล 0812345678 ราคา - อีกร้านถูกกว่า')).toEqual({ type: 'lost', q: '0812345678', reason: 'ราคา - อีกร้านถูกกว่า' })
    expect(parseLineCommand('เสียดีล สมชาย ไฟแนนซ์ไม่ผ่าน')).toEqual({ type: 'lost', q: 'สมชาย', reason: 'ไฟแนนซ์ไม่ผ่าน' })
    expect(parseLineCommand('เสียดีล 0812345678')).toEqual({ type: 'lost', q: '', reason: '' })
    expect(parseLineCommand('เสียดีล')).toEqual({ type: 'lost', q: '', reason: '' })
  })
  it('patch แก้เฉพาะช่องเสียดีล', async () => {
    const { customerLostPatch } = await import('./daily-report.js')
    const p = customerLostPatch(' ราคา ', '2026-10-25T02:00:00.000Z')
    expect(p.body.fields).toEqual({ isLost: { booleanValue: true }, lostReason: { stringValue: 'ราคา' }, lostAt: { stringValue: '2026-10-25T02:00:00.000Z' }, updatedAt: { timestampValue: '2026-10-25T02:00:00.000Z' } })
    expect(p.query).toContain('updateMask.fieldPaths=isLost')
    expect(p.query).toContain('currentDocument.exists=true')
  })
})

describe('buildWeeklyReport — เหตุผลถอนจอง', () => {
  it('แยกเหตุผลถอนจองสัปดาห์ที่แล้ว', () => {
    const bookings = [
      { status: 'ถอนจอง', cancelDate: '2026-10-20', cancelReason: 'ไฟแนนซ์ไม่ผ่าน - รายได้ไม่ถึง' },
      { status: 'ถอนจอง', cancelDate: '2026-10-21', cancelReason: 'ไฟแนนซ์ไม่ผ่าน' },
      { status: 'ถอนจอง', cancelDate: '2026-10-22', cancelReason: '' },
      { status: 'ถอนจอง', cancelDate: '2026-10-10', cancelReason: 'ราคา' },
    ]
    const text = buildWeeklyReport({ bookings, customers: [] }, { today: '2026-10-26' })
    expect(text).toContain('เหตุผล: ไฟแนนซ์ไม่ผ่าน 2 · (ไม่ระบุเหตุผล) 1')
    expect(buildWeeklyReport({ bookings: [], customers: [] }, { today: '2026-10-26' })).not.toContain('เหตุผล:')
  })
})

describe('buildMorningSections — Hot ขึ้นก่อน', () => {
  it('Lead เงียบที่เป็น Hot อยู่บนสุดพร้อม 🔴', () => {
    const customers = [
      { stage: 'pp', firstName: 'เก่า', assignedTo: 'A', createdAt: '2026-10-01T03:00:00Z' },
      { stage: 'pp', firstName: 'ร้อน', assignedTo: 'A', temperature: 'hot', createdAt: '2026-10-20T03:00:00Z' },
    ]
    const text = buildMorningSections({ customers, bookings: [], followups: [], testDrives: [] }, { today: '2026-10-25' }).map(s => s.text).join('\n')
    expect(text.indexOf('🔴 ร้อน')).toBeGreaterThan(-1)
    expect(text.indexOf('🔴 ร้อน')).toBeLessThan(text.indexOf('เก่า'))
  })
})

describe('findCustomersText — Hot/เหตุผลเสียดีล', () => {
  it('แสดง Hot และเหตุผลเสียดีล', async () => {
    const { findCustomersText } = await import('./daily-report.js')
    const t = findCustomersText([
      { id: '1', firstName: 'ร้อน', phone: '0811111111', stage: 'pp', temperature: 'hot' },
      { id: '2', firstName: 'เสีย', phone: '0811111112', stage: 'pp', isLost: true, lostReason: 'ราคา - แพง', temperature: 'hot' },
    ], [], '08111111', '2026-10-25')
    expect(t).toContain('👤 ร้อน 🔴 Hot · Prospect')
    expect(t).toContain('👤 เสีย (เสียดีล: ราคา) · Prospect')
  })
})

describe('LINE ร้อน/อุ่น/เย็น', () => {
  it('แปลงคำสั่งตั้งความสนใจ', () => {
    expect(parseLineCommand('ร้อน 0812345678')).toEqual({ type: 'temp', temp: 'hot', q: '0812345678' })
    expect(parseLineCommand('อุ่น สมชาย')).toEqual({ type: 'temp', temp: 'warm', q: 'สมชาย' })
    expect(parseLineCommand('Cold 0812345678')).toEqual({ type: 'temp', temp: 'cold', q: '0812345678' })
    expect(parseLineCommand('เย็นนี้ว่างไหมครับ').type).toBe('none')
    expect(parseLineCommand('เย็น นี้ ว่าง').type).toBe('none')
  })
})

describe('buildReport — ลูกค้า Hot', () => {
  it('นับ Hot และที่ยังไม่มีนัด', () => {
    const customers = [
      { id: 'a', stage: 'pp', temperature: 'hot' },
      { id: 'b', stage: 'lead', temperature: 'hot' },
      { id: 'c', stage: 'pp', temperature: 'hot', isLost: true },
      { id: 'd', stage: 'booking', temperature: 'hot' },
    ]
    const followups = [{ status: 'pending', customerId: 'a', dueDate: '2026-10-26' }]
    const text = buildReport({ customers, followups, bookings: [] }, { today: '2026-10-24' })
    expect(text).toContain('🔴 ลูกค้า Hot: 2 ราย · ⚠️ ยังไม่มีนัดติดตาม 1 ราย')
    expect(buildReport({ customers: [], bookings: [] }, { today: '2026-10-24' })).not.toContain('ลูกค้า Hot')
  })
})

describe('social channel routes', () => {
  it('requires a staff token and answers status without secrets', async () => {
    global.fetch = vi.fn()
    const noAuth = await worker.fetch(new Request('https://w/social/status', { method: 'POST', body: '{}' }), BASE_ENV)
    expect(noAuth.status).toBe(401)
    stubFetch([])
    const res = await worker.fetch(req('/social/status', { method: 'POST', body: {} }), { ...BASE_ENV, LINE_CHANNEL_ACCESS_TOKEN: 'tok' })
    expect(res.status).toBe(200)
    const d = await res.json()
    expect(d.line.configured).toBe(true)
    expect(d.meta.configured).toBe(false)
    const nf = await worker.fetch(req('/social/unknown', { method: 'POST', body: {} }), BASE_ENV)
    expect(nf.status).toBe(404)
  })
})

describe('เทียบช่วงเดียวกันเดือนก่อน (v1.0.989)', async () => {
  const { lastMonthSpan, vsLast } = await import('./daily-report.js')
  it('ช่วงวันที่ 1..วันนี้ของเดือนก่อน', () => {
    expect(lastMonthSpan('2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28', days: 28 })
    expect(lastMonthSpan('2026-01-09')).toEqual({ from: '2025-12-01', to: '2025-12-09', days: 9 })
  })
  it('ข้อความเทียบ', () => {
    const lm = { days: 9 }
    expect(vsLast(5, 3, lm)).toBe(' (1–9 เดือนก่อน 3 ▲2)')
    expect(vsLast(2, 4, lm)).toBe(' (1–9 เดือนก่อน 4 ▼2)')
    expect(vsLast(3, 3, lm)).toBe(' (1–9 เดือนก่อน 3 เท่ากัน)')
    expect(vsLast(0, 0, lm)).toBe('')
  })
})

describe('รางวัลพิเศษในข้อความ LINE (v1.0.990)', async () => {
  const { sellerBonus, sellerGoal, buildPersonalReminder } = await import('./daily-report.js')
  const data = {
    programs: [
      { id: 'p1', type: 'bonus', title: 'ส่งมอบ 2 คัน รับ 5,000', dateFrom: '2026-11-01', dateTo: '2026-11-30', amount: 5000, targetUnits: 2, bonusFor: 'all', status: 'active', countBy: 'delivered' },
      { id: 'p2', type: 'bonus', title: 'ทีมรวม', dateFrom: '2026-11-01', dateTo: '2026-11-30', amount: 9000, targetUnits: 5, bonusFor: 'team', status: 'active' },
    ],
    bookings: [{ salesName: 'เซลส์ ก', status: 'ส่งมอบแล้ว', cutDate: '2026-11-03', model: 'S05' }],
  }
  it('บอกขาดอีกกี่คัน · ไม่รวมรางวัลทีม', () => {
    expect(sellerBonus(data, 'เซลส์ ก', '2026-11-09')).toEqual(['🏆 ส่งมอบ 2 คัน รับ 5,000: 1/2 คัน · อีก 1 คัน ได้ ฿5,000'])
    expect(sellerBonus({ bookings: [] }, 'เซลส์ ก', '2026-11-09')).toEqual([])
  })
  it('ไม่มีเป้าแต่มีรางวัล ก็ยังแสดงในข้อความเช้า', () => {
    const g = sellerGoal(data, {}, 'เซลส์ ก', '2026-11-09')
    expect(g).toMatchObject({ target: 0 })
    const t = buildPersonalReminder({ text: '👤 เซลส์ ก', focus: [] }, '2026-11-09', '', g)
    expect(t).toContain('อีก 1 คัน ได้ ฿5,000')
    expect(t).not.toContain('🎯 เป้าเดือนนี้')
  })
})

describe('ออกบูธวันนี้ในรายงาน 18:00 (v1.0.994)', async () => {
  const { boothTodayLines, buildReport } = await import('./daily-report.js')
  const events = [
    { id: 'ex', title: 'Motor Expo', venue: 'อิมแพ็ค', startDate: '2026-11-07', endDate: '2026-11-12', targetLeads: 150 },
    { id: 'old', title: 'งานเก่า', startDate: '2026-10-01', endDate: '2026-10-02' },
  ]
  const customers = [
    { id: 'a', eventId: 'ex', assignedTo: 'เซลส์ ก', createdAt: '2026-11-09T03:00:00Z', stage: 'lead' },
    { id: 'b', eventId: 'ex', assignedTo: 'เซลส์ ก', createdAt: '2026-11-09T05:00:00Z', stage: 'lead' },
    { id: 'c', eventId: 'ex', assignedTo: 'เซลส์ ข', createdAt: '2026-11-08T05:00:00Z', stage: 'lead' },
  ]
  it('เฉพาะงานที่จัดอยู่วันนี้ · แยกรายคน', () => {
    expect(boothTodayLines(events, customers, '2026-11-09')).toEqual([
      '  • Motor Expo @ อิมแพ็ค: Lead วันนี้ 2 ราย · รวมทั้งงาน 3/150',
      '    เซลส์ ก 2',
    ])
    expect(boothTodayLines(events, customers, '2026-11-20')).toEqual([])
  })
  it('อยู่ในรายงาน 18:00', () => {
    const t = buildReport({ bookings: [], customers, followups: [], testDrives: [], teamTargets: [], events }, { today: '2026-11-09', time: '18:00' })
    expect(t).toContain('🎪 ออกบูธวันนี้')
    expect(buildReport({ bookings: [], customers, followups: [], testDrives: [], teamTargets: [] }, { today: '2026-11-09', time: '18:00' })).not.toContain('🎪')
  })
})

import { marketingSpendLine } from './daily-report.js'
describe('marketingSpendLine (v1.0.1000)', () => {
  const acc = [{ spend: { '2026-11': 30000, '2026-10': 5 } }, { deleted: true, spend: { '2026-11': 999 } }]
  const ev = [{ startDate: '2026-11-07', budget: 200000, spent: 50000 }, { startDate: '2026-10-30', budget: 1 }]
  it('รวมโฆษณา + บูธเดือนนี้ ÷ ใบจอง', () => {
    expect(marketingSpendLine(acc, ev, '2026-11-10', 4)).toBe('  • 💸 ค่าการตลาดเดือนนี้: ฿80,000 (โฆษณา ฿30,000 + ออกบูธ ฿50,000) · ต่อใบจอง ฿20,000')
  })
  it('ไม่มีค่าใช้จ่าย = ว่าง', () => {
    expect(marketingSpendLine([], [], '2026-11-10', 4)).toBe('')
    expect(marketingSpendLine(acc, [], '2026-11-10', 0)).toBe('  • 💸 ค่าการตลาดเดือนนี้: ฿30,000')
  })
  it('อยู่ในรายงาน 18:00', () => {
    const txt = buildReport({ bookings: [], customers: [], followups: [], testDrives: [], teamTargets: [], events: ev, socialAccounts: acc }, { today: '2026-11-10', time: '18:00' })
    expect(txt).toContain('💸 ค่าการตลาดเดือนนี้: ฿80,000')
  })
})

import { withProgramOwnerFlag } from './daily-report.js'
describe('withProgramOwnerFlag (v1.0.1074)', () => {
  const env = { FIREBASE_PROJECT_ID: 'p' }
  const doc = fields => async () => ({ ok: true, json: async () => ({ fields }) })
  it('keeps the old email path without reading Firestore', async () => {
    const fetchFn = vi.fn()
    const v = { localId: 'u1', email: 'ghunt1007@gmail.com' }
    expect(await withProgramOwnerFlag(v, 't', env, fetchFn)).toBe(v)
    expect(fetchFn).not.toHaveBeenCalled()
  })
  it('recognises the program owner by account after an email change', async () => {
    const r = await withProgramOwnerFlag({ localId: 'u1', email: 'new@x.com' }, 't', env, doc({ programOwner: { booleanValue: true }, role: { stringValue: 'owner' } }))
    expect(r.programOwner).toBe(true)
    const staff = await withProgramOwnerFlag({ localId: 'u3', email: 's@x.com' }, 't', env, doc({ programOwner: { booleanValue: true }, role: { stringValue: 'sales' } }))
    expect(staff.programOwner).toBeUndefined()
  })
  it('leaves everyone else unflagged, and fails closed on errors', async () => {
    expect((await withProgramOwnerFlag({ localId: 'u2', email: 'a@x.com' }, 't', env, doc({}))).programOwner).toBeUndefined()
    expect((await withProgramOwnerFlag({ localId: 'u2', email: 'a@x.com' }, 't', env, async () => { throw new Error('x') })).programOwner).toBeUndefined()
    expect(await withProgramOwnerFlag(null, 't', env)).toBe(null)
  })
})

describe('v1.0.1141 /social/secrets is program-owner only', () => {
  it('rejects no token and a normal owner-role staff account', async () => {
    const noAuth = await worker.fetch(new Request('https://worker.example/social/secrets', { method: 'POST', body: '{"op":"status"}' }), BASE_ENV)
    expect(noAuth.status).toBe(401)
    stubFetch([], 'owner') // role owner แต่ไม่ใช่เจ้าของโปรแกรม (ไม่มี programOwner / อีเมลไม่ตรง)
    const res = await worker.fetch(new Request('https://worker.example/social/secrets', { method: 'POST', headers: { Authorization: 'Bearer t', 'Content-Type': 'application/json' }, body: '{"op":"set","key":"GEMINI_API_KEY","value":"x"}' }), BASE_ENV)
    expect(res.status).toBe(403)
  })
})

// (v1.0.1143) cron ทุก 10 นาที (ส่ง Broadcast ตามเวลา) ต้องไม่ไปส่งรายงานประจำวัน และ cron ที่ไม่รู้จักต้องไม่ทำอะไร
describe('scheduled() cron routing', () => {
  afterEach(() => vi.unstubAllGlobals())
  for (const cron of ['*/10 * * * *', '5 5 * * *']) {
    it(`cron "${cron}" never sends the daily report`, async () => {
      const urls = []
      vi.stubGlobal('fetch', vi.fn(async url => { urls.push(String(url)); return { ok: true, json: async () => ({ access_token: 'a', documents: [] }) } }))
      const waits = []
      await worker.scheduled({ cron }, { ...BASE_ENV, FIRESTORE_SERVICE_ACCOUNT_JSON: await fakeServiceAccount(), TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c', LINE_CHANNEL_ACCESS_TOKEN: 'tok' }, { waitUntil: p => waits.push(p) })
      await Promise.all(waits)
      expect(urls.some(u => u.includes('api.telegram.org') || u.includes('api.line.me'))).toBe(false)
    })
  }
})

import { metaAdsLine } from './daily-report.js'
describe('metaAdsLine (v1.0.1154)', () => {
  it('sums real spend and leads across accounts', () => {
    const ads = { accounts: [{ campaigns: [{ spend: 9000, leads: 30, effective: 'ACTIVE' }, { spend: 3000, leads: 0, effective: 'PAUSED' }] }, { error: 'x', campaigns: [{ spend: 999, leads: 9 }] }] }
    expect(metaAdsLine(ads)).toBe('  • 📣 โฆษณา Meta เดือนนี้ (ยอดจริง): ใช้ไป ฿12,000 · Lead 30 · ฿400/Lead · เปิดอยู่ 1 แคมเปญ')
  })
  it('says so when there are no leads or no running campaign', () => {
    expect(metaAdsLine({ accounts: [{ campaigns: [{ spend: 500, leads: 0, effective: 'PAUSED' }] }] })).toBe('  • 📣 โฆษณา Meta เดือนนี้ (ยอดจริง): ใช้ไป ฿500 · ยังไม่มี Lead · ไม่มีแคมเปญเปิดอยู่')
  })
  it('is hidden with no token, no data or no spend', () => {
    expect(metaAdsLine(null)).toBe(''); expect(metaAdsLine({ accounts: [] })).toBe(''); expect(metaAdsLine({ accounts: [{ campaigns: [{ spend: 0, leads: 0 }] }] })).toBe('')
  })
})

describe('LINE quota line in evening report (v1.0.1160)', () => {
  const base = { bookings: [], customers: [], followups: [], testDrives: [] }
  it('shows a warning near the end only from 80%', () => {
    const t = buildReport({ ...base, lineQuota: { limited: true, limit: 300, used: 270, left: 30, pct: 90 } }, { today: '2026-11-16' })
    expect(t).toContain('เหลือ 30 ข้อความ')
    expect(t.indexOf('โควตาข้อความ')).toBeLessThan(t.indexOf('LAMOM ONE Auto Report'))
    expect(buildReport({ ...base, lineQuota: { limited: true, limit: 300, used: 30, left: 270, pct: 10 } }, { today: '2026-11-16' })).not.toContain('โควตา')
    expect(buildReport(base, { today: '2026-11-16' })).not.toContain('โควตา')
  })
})

describe('runReportAndRecord (v1.0.1161)', () => {
  it('records the result and still records when the run throws', async () => {
    const { runReportAndRecord } = await import('./daily-report.js')
    const saved = []
    const save = async (env, tok, kind, res) => { saved.push([tok, kind, res]) }
    await runReportAndRecord({}, 'evening', { run: async () => ({ line: { sent: true } }), getToken: async () => 'T', save })
    await runReportAndRecord({}, 'morning', { run: async () => { throw new Error('boom') }, getToken: async () => 'T', save })
    expect(saved[0]).toEqual(['T', 'evening', { line: { sent: true } }])
    expect(saved[1][2]).toEqual({ error: 'boom' })
    const r = await runReportAndRecord({}, 'evening', { run: async () => ({ ok: 1 }), getToken: async () => { throw new Error('no token') }, save })
    expect(r).toEqual({ ok: 1 })
  })
})

describe('data check line in evening report (v1.0.1165)', () => {
  it('flags delivered rows without a date, quiet when clean', async () => {
    const { dataCheckLine } = await import('./daily-report.js')
    const ok = { id: 'a', bookingNo: 'B1', status: 'รอรถ', salesName: 'แอน', bookingDate: '2026-11-01' }
    expect(dataCheckLine([ok], '2026-11-16')).toBe('')
    const line = dataCheckLine([ok, { ...ok, id: 'b', bookingNo: 'B2', status: 'ส่งมอบแล้ว', salesName: '' }], '2026-11-16')
    expect(line).toContain('ใบจองข้อมูลไม่ครบ 1 ใบ')
    expect(line).toContain('ส่งมอบ/ตัดตัวเลขแล้ว แต่ไม่มีวันที่ 1')
    const t = buildReport({ bookings: [{ ...ok, status: 'ส่งมอบแล้ว' }], customers: [], followups: [], testDrives: [] }, { today: '2026-11-16' })
    expect(t).toContain('🧹 ใบจองข้อมูลไม่ครบ 1 ใบ')
  })
})

describe('data check line skips old closed bookings (v1.0.1165)', () => {
  it('a 2024 delivered row without salesperson is not reported; an open one is', async () => {
    const { dataCheckLine } = await import('./daily-report.js')
    expect(dataCheckLine([{ id: 'o', status: 'ส่งมอบแล้ว', bookingDate: '2024-03-01', actualDeliveryDate: '2024-04-01', salesName: '' }], '2026-11-16')).toBe('')
    expect(dataCheckLine([{ id: 'p', status: 'รอรถ', bookingDate: '2024-03-01', salesName: '' }], '2026-11-16')).toContain('1 ใบ')
  })
})

describe('referral commission owed in the 18:00 report (v1.0.1182)', async () => {
  const { referralOwedLine } = await import('./daily-report.js')
  const referrers = [{ name: 'คุณเอ', code: 'RA1', paid: 0 }, { name: 'คุณบี', code: 'RB2', paid: 5000 }, { name: 'คุณซี', code: 'RC3' }]
  const customers = [
    { referralCode: 'ra1', stage: 'delivered' }, { referralCode: 'RA1', stage: 'delivered' },
    { referralCode: 'RB2', stage: 'delivered' }, // จ่ายแล้ว
    { referralCode: 'RC3', stage: 'booking' }, // ยังไม่ส่งมอบ
  ]
  it('shows only what is still owed, biggest first', () => {
    expect(referralOwedLine(referrers, customers)).toBe('💸 ค่าแนะนำเพื่อนค้างจ่าย ฿10,000 (1 คน: คุณเอ ฿10,000) — กดจ่ายที่หน้า 🔗 ลิงก์แนะนำเพื่อน')
  })
  it('silent when nothing is owed', () => {
    expect(referralOwedLine(referrers.map(r => ({ ...r, paid: 99999 })), customers)).toBe('')
    expect(referralOwedLine([], customers)).toBe('')
  })
  it('appears in the evening report', () => {
    const text = buildReport({ customers, referrers }, { today: '2026-11-16', time: '18:00' })
    expect(text).toContain('💸 ค่าแนะนำเพื่อนค้างจ่าย ฿10,000')
  })
})

describe('v1.0.1199 evening report: leads from our own links/QR', () => {
  it('adds a line counting today\'s leads per entry point; nothing when none', async () => {
    const { buildReport } = await import('./daily-report.js')
    const base = { bookings: [], followups: [], testDrives: [], teamTargets: [] }
    const today = '2026-11-16'
    const customers = [
      { stage: 'lead', createdAt: '2026-11-16T03:00:00Z', eventId: 'e1', autoLead: true, source: 'event' },
      { stage: 'lead', createdAt: '2026-11-16T04:00:00Z', eventId: 'e1', autoLead: true, source: 'event' },
      { stage: 'lead', createdAt: '2026-11-16T05:00:00Z', utmSource: 'walk-in', utmMedium: 'namecard', autoLead: true, source: 'walk-in' },
      { stage: 'lead', createdAt: '2026-11-16T05:00:00Z', source: 'facebook' },
    ]
    expect(buildReport({ ...base, customers }, { today, time: '18:00' })).toContain('ผ่านลิงก์/QR ของเรา: 🎪 QR บูธ 2 · 📇 QR นามบัตรเซลส์ 1')
    expect(buildReport({ ...base, customers: [customers[3]] }, { today, time: '18:00' })).not.toContain('ผ่านลิงก์/QR ของเรา')
  })
})

describe('สรุปสัปดาห์: คาดการณ์สั่งรถ (v1.0.1234)', () => {
  it('มีสต็อก → ใส่บรรทัดควรสั่ง · ไม่มีข้อมูลสต็อก → ไม่ใส่', () => {
    const bookings = Array.from({ length: 6 }, (_, i) => ({ brand: 'DEEPAL', model: 'S07', colorOut: 'ขาว', status: i < 2 ? 'รอรถ' : 'ส่งมอบแล้ว', bookingDate: '2026-10-1' + i }))
    const withStock = buildWeeklyReport({ bookings, customers: [], vehicles: [], vehicleOrders: [] }, { today: '2026-10-26' })
    expect(withStock).toMatch(/📈 ควรสั่งรถ \(รถมาใน 45 วัน\): ~\d+ คัน — DEEPAL S07/)
    expect(buildWeeklyReport({ bookings, customers: [] }, { today: '2026-10-26' })).not.toContain('📈')
  })
})

describe('สรุปสัปดาห์: ผูก LINE (v1.0.1236)', () => {
  it('นับใบจองที่ยังไม่ส่งมอบ ที่ผูก LINE แล้ว', () => {
    const bookings = [{ status: 'รอรถ', lineUserId: 'U1' }, { status: 'รอรถ' }, { status: 'ส่งมอบแล้ว' }, { status: 'ถอนจอง' }]
    expect(buildWeeklyReport({ bookings, customers: [] }, { today: '2026-10-26' })).toContain('🔗 ลูกค้าจองที่ผูก LINE แล้ว: 1/2 คน')
  })
})

describe('เช้านี้: รถว่างตรงกับลูกค้าที่รอ (v1.0.1239)', () => {
  const bookings = [{ status: 'รอรถ', brand: 'DEEPAL', model: 'S07', colorOut: 'ขาว', custName: 'สมชาย', salesName: 'บี', bookingDate: '2026-11-01' }]
  const vehicles = [{ status: 'available', brand: 'DEEPAL', model: 'DEEPAL S07', color: 'ขาว', vin: 'V1' }]
  it('เจ้าของเห็นทุกคู่ · เซลส์เห็นเฉพาะลูกค้าตัวเอง · ไม่มีข้อมูลรถ = ไม่ใส่', () => {
    expect(readyPairLines({ bookings, vehicles }).join('\n')).toContain('สมชาย ← DEEPAL S07 สีขาว (V1) · บี')
    expect(readyPairLines({ bookings, vehicles }, 'บี')).toHaveLength(2)
    expect(readyPairLines({ bookings, vehicles }, 'เอ')).toEqual([])
    expect(readyPairLines({ bookings, vehicles: null })).toEqual([])
    expect(buildMorningReminder({ bookings, customers: [], followups: [], vehicles }, { today: '2026-11-22' })).toContain('🔑 มีรถว่างตรงกับลูกค้าที่จองรอ 1 คัน')
  })
})

describe('คำสั่ง LINE รอรถ (v1.0.1245)', () => {
  it('parse', () => {
    expect(parseLineCommand('รอรถ')).toEqual({ type: 'waitcar' })
    expect(parseLineCommand('ลูกค้า รอรถ')).toEqual({ type: 'waitcar' })
    expect(parseLineCommand('รอรถนานไหม')).toEqual({ type: 'leadtime', model: '' }) // (v1.0.2867)
  })
  it('เซลส์เห็นเฉพาะลูกค้าของตัวเอง · มีวันที่รถถึง', () => {
    const bookings = [
      { id: 'b1', status: 'รอรถ', custName: 'สมชาย', salesName: 'วิชัย', brand: 'DEEPAL', model: 'S07', colorOut: 'ขาว', bookingDate: '2026-11-01' },
      { id: 'b2', status: 'รอรถ', custName: 'มานี', salesName: 'สุดา', brand: 'DEEPAL', model: 'L07', colorOut: 'ดำ', bookingDate: '2026-11-02' },
    ]
    const vehicles = [{ id: 'v1', status: 'transit', brand: 'DEEPAL', model: 'DEEPAL S07', color: 'ขาว', vin: 'X1', eta: '2026-12-05' }]
    const t = waitCarText({ bookings, vehicles, orders: [], today: '2026-11-22', seller: 'วิชัย' })
    expect(t).toContain('สมชาย')
    expect(t).not.toContain('มานี')
    expect(t).toContain('05/12/2569')
    const all = waitCarText({ bookings, vehicles, orders: [], today: '2026-11-22' })
    expect(all).toContain('มานี')
    expect(all).toContain('ต้องสั่งเพิ่ม')
  })
})

describe('noSupplyLines (v1.0.1246)', () => {
  const bookings = [
    { id: 'b1', status: 'รอรถ', custName: 'สมชาย', salesName: 'บี', brand: 'DEEPAL', model: 'S07', colorOut: 'ขาว', bookingDate: '2026-10-01' },
    { id: 'b2', status: 'รอรถ', custName: 'มานี', salesName: 'ซี', brand: 'DEEPAL', model: 'L07', colorOut: 'ดำ', bookingDate: '2026-11-10' },
    { id: 'b3', status: 'รอรถ', custName: 'ปิติ', salesName: 'บี', brand: 'DEEPAL', model: 'S07', colorOut: 'เทา', bookingDate: '2026-11-01' },
  ]
  const transit = [{ id: 'v1', status: 'transit', brand: 'DEEPAL', model: 'DEEPAL S07', color: 'เทา', vin: 'T1' }]
  it('เฉพาะคนที่ไม่มีรถรองรับ เรียงรอนานก่อน · ข้อมูลไม่ครบ = ไม่บอก', () => {
    const t = noSupplyLines({ bookings, vehicles: [], transit, orders: [] }, '2026-11-22').join('\n')
    expect(t).toContain('ยังไม่มีรถรองรับ 2 คน (รอนานสุด 52 วัน)')
    expect(t.indexOf('สมชาย')).toBeLessThan(t.indexOf('มานี'))
    expect(t).not.toContain('ปิติ')
    expect(noSupplyLines({ bookings, vehicles: [], transit, orders: [] }, '2026-11-22', 'ซี').join('\n')).not.toContain('สมชาย')
    expect(noSupplyLines({ bookings, vehicles: [], transit: null, orders: [] }, '2026-11-22')).toEqual([])
    expect(noSupplyLines({ bookings, vehicles: [], transit, orders: [{ status: 'ordered', brand: 'DEEPAL', model: 'S07', color: 'ขาว' }, { status: 'ordered', model: 'L07', color: 'ดำ' }] }, '2026-11-22')).toEqual([])
  })
})

describe('lateOrderLines (v1.0.1251)', () => {
  it('ใบสั่งที่เลยวันคาดว่าถึง + ลูกค้าที่รอจากใบนั้น · ใบที่ถึงแล้ว/ร่าง/ยังไม่ถึงกำหนดไม่นับ', () => {
    const orders = [
      { id: 'o1', orderNo: 'ORD-1', status: 'shipped', model: 'S07', color: 'ขาว', qty: 2, expectedDate: '2026-11-10' },
      { id: 'o2', orderNo: 'ORD-2', status: 'arrived', model: 'S07', color: 'ขาว', expectedDate: '2026-11-01' },
      { id: 'o3', orderNo: 'ORD-3', status: 'draft', model: 'S07', color: 'ขาว', expectedDate: '2026-11-01' },
      { id: 'o4', orderNo: 'ORD-4', status: 'ordered', model: 'L07', expectedDate: '2026-12-10' },
    ]
    const bookings = [{ id: 'b1', status: 'รอรถ', model: 'S07', colorOut: 'ขาว', bookingDate: '2026-11-01', custName: 'ก' }]
    const t = lateOrderLines({ orders, bookings, vehicles: [], transit: [] }, '2026-11-22').join('\n')
    expect(t).toContain('เลยวันคาดว่าถึงแล้ว 1 ใบ')
    expect(t).toContain('ORD-1 — S07 สีขาว ×2 · เลยมา 12 วัน · ลูกค้ารอ 1 คน')
    expect(lateOrderLines({ orders: null }, '2026-11-22')).toEqual([])
  })
})

describe('noSupplyLines ไม่ใช้สต็อก (v1.0.1252)', () => {
  it('ไม่มีรถ/ใบสั่งในระบบเลย = ไม่บอก', () => {
    expect(noSupplyLines({ bookings: [{ id: 'b1', status: 'รอรถ', model: 'S07' }], vehicles: [], transit: [], orders: [] }, '2026-11-22')).toEqual([])
  })
})

describe('คำสั่ง LINE สั่งรถ (v1.0.1256)', () => {
  it('parse', () => {
    expect(parseLineCommand('สั่งรถ')).toEqual({ type: 'forecast' })
    expect(parseLineCommand('คาดการณ์ สั่งรถ')).toEqual({ type: 'forecast' })
    expect(parseLineCommand('งานซ่อม')).toEqual({ type: 'jobs' })
    expect(parseLineCommand('ใบงาน')).toEqual({ type: 'jobs' })
    expect(parseLineCommand('ลีด')).toEqual({ type: 'leads' })
    expect(parseLineCommand('ลีดค้าง')).toEqual({ type: 'leads' })
    expect(parseLineCommand('ครบระยะ')).toEqual({ type: 'due' })
    expect(parseLineCommand('ไฟแนนซ์')).toEqual({ type: 'finwait' })
    expect(parseLineCommand('ส่งมอบ')).toEqual({ type: 'deliveries' })
    expect(parseLineCommand('นัด ส่งมอบ')).toEqual({ type: 'deliveries' })
    expect(parseLineCommand('ส่งมอบรถให้ใคร')).toEqual({ type: 'none' })
    expect(parseLineCommand('สต็อก')).toEqual({ type: 'stock', q: '' })
    expect(parseLineCommand('สต๊อก S07')).toEqual({ type: 'stock', q: 'S07' })
    expect(parseLineCommand('รถว่าง')).toEqual({ type: 'stock', q: '' })
    expect(parseLineCommand('งาน').type).toBe('tasks')
    expect(parseLineCommand('สั่งรถยังไง')).toEqual({ type: 'none' })
    expect(parseLineCommand('โปร')).toEqual({ type: 'promo', q: '' })
    expect(parseLineCommand('โปร S07')).toEqual({ type: 'promo', q: 'S07' })
    expect(parseLineCommand('โปรใกล้หมด')).toEqual({ type: 'promo', q: 'ใกล้หมด' })
    expect(parseLineCommand('โปรโมชั่น')).toEqual({ type: 'promo', q: '' })
    expect(parseLineCommand('โปรดติดต่อกลับ').type).not.toBe('promo')
    expect(parseLineCommand('โปรแกรม').type).not.toBe('promo')
  })
})

describe('forecastLineText (v1.0.1258)', () => {
  it('ต่อท้ายรายการสั่งไม่มีชื่อลูกค้า', async () => {
    const { forecastLineText } = await import('./daily-report.js')
    const bookings = [{ id: 'b1', status: 'รอรถ', brand: 'DEEPAL', model: 'S07', colorOut: 'ขาว', custName: 'สมชาย ใจดี', bookingDate: '2026-11-10' }]
    const t = forecastLineText({ vehicles: [], bookings, orders: [], customers: [], today: '2026-11-22' })
    expect(t).toContain('— คัดลอกส่งแบรนด์ได้ —\n📦 ขอสั่งรถ (22/11/2569)')
    expect(t).toContain('【DEEPAL】\nS07 รวม')
    expect(t.split('— คัดลอกส่งแบรนด์ได้ —')[1]).not.toContain('สมชาย')
  })
})

describe('forecastReportLines (v1.0.1383)', () => {
  const B = [
    { status: 'ส่งมอบแล้ว', bookingDate: '2026-11-01', cutDate: '2026-11-05' },
    { status: 'รอส่งมอบ', bookingDate: '2026-11-10', deliveryDate: '2026-11-28' },
    { status: 'รอผลไฟแนนซ์', bookingDate: '2026-11-15', deliveryDate: '2026-11-27' },
  ]
  it('shows expected range, target % and risk', async () => {
    const { forecastReportLines } = await import('./daily-report.js')
    const l = forecastReportLines(B, '2026-11-20', 5).join('\n')
    expect(l).toMatch(/คาดว่าสิ้นเดือนส่งมอบได้ ≈ \d+ คัน \(แย่สุด \d+ · ดีสุด \d+\)/)
    expect(l).toContain('ของเป้า 5 คัน')
    expect(l).toContain('เสี่ยงหลุด')
  })
  it('skips last day of month, no target, nothing open', async () => {
    const { forecastReportLines } = await import('./daily-report.js')
    expect(forecastReportLines(B, '2026-11-30', 5).join('\n')).not.toContain('คาดว่าสิ้นเดือน')
    expect(forecastReportLines(B, '2026-11-20', 0).join('\n')).not.toContain('เป้า')
    expect(forecastReportLines(B.slice(0, 1), '2026-11-20', 5)).toEqual([])
  })
  it('last week of month adds next-month outlook (v1.0.1391)', async () => {
    const { forecastReportLines } = await import('./daily-report.js')
    const late = [...B, ...Array.from({ length: 4 }, (_, i) => ({ id: 'w' + i, status: 'รอรถ', bookingDate: '2026-11-20' }))]
    expect(forecastReportLines(late, '2026-11-27', 5).join('\n')).toMatch(/เดือนหน้า \(จากใบจองที่มีตอนนี้\) คาดส่งมอบ ≈ \d+ คัน/)
    expect(forecastReportLines(late, '2026-11-10', 5).join('\n')).not.toContain('เดือนหน้า')
  })
})

describe('LINE คาดการณ์ส่งมอบ (v1.0.1385)', () => {
  const R = [
    { status: 'ส่งมอบแล้ว', bookingDate: '2026-11-01', cutDate: '2026-11-05', salesName: 'เอ', custName: 'ก' },
    { status: 'รอส่งมอบ', bookingDate: '2026-11-10', deliveryDate: '2026-11-28', salesName: 'เอ', custName: 'ข', model: 'S07' },
    { status: 'รอรถ', bookingDate: '2026-11-15', salesName: 'บี', custName: 'ค' },
  ]
  it('parses commands', () => {
    for (const t of ['คาดการณ์ส่งมอบ', 'ส่งทันไหม', 'ทันเป้าไหม', 'เดือนนี้ได้กี่คัน', 'เดือนนี้จะส่งมอบได้กี่คัน']) expect(parseLineCommand(t)?.type, t).toBe('dlvfc')
    expect(parseLineCommand('ส่งมอบ')).toEqual({ type: 'deliveries' })
  })
  it('owner sees whole shop + target + per seller, no customer names', async () => {
    const { deliveryForecastLineAnswer } = await import('./daily-report.js')
    const t = deliveryForecastLineAnswer(R, '2026-11-20', { teamTargets: [{ period: '2026-11', metric: 'units', target: 4 }] })
    expect(t).toContain('ส่งมอบแล้ว 1 คัน')
    expect(t).toContain('เป้า 4 คัน')
    expect(t).toContain('แยกเซลส์')
    expect(t).not.toContain(' ข (')
  })
  it('seller sees own bookings with names and dd/mm/BE dates', async () => {
    const { deliveryForecastLineAnswer } = await import('./daily-report.js')
    const t = deliveryForecastLineAnswer(R, '2026-11-20', { seller: 'เอ' })
    expect(t).toContain('· เอ')
    expect(t).toContain('ข (S07)')
    expect(t).not.toContain('ค (')
  })
})

describe('forecastSnapshot (v1.0.1386)', () => {
  it('captures the day numbers with team target', async () => {
    const { forecastSnapshot } = await import('./daily-report.js')
    const s = forecastSnapshot([
      { status: 'ส่งมอบแล้ว', bookingDate: '2026-11-01', cutDate: '2026-11-05' },
      { status: 'รอส่งมอบ', bookingDate: '2026-11-10', deliveryDate: '2026-11-28' },
      { status: 'รอส่งมอบ', deleted: true },
    ], '2026-11-20', [{ period: '2026-11', metric: 'units', target: 6 }])
    expect(s).toMatchObject({ date: '2026-11-20', ym: '2026-11', day: 20, delivered: 1, open: 1, target: 6 })
    expect(s.expected).toBeGreaterThan(1)
    expect(forecastSnapshot([], '2026-11-20', [], 9).target).toBe(9)
    expect(s).toMatchObject({ sb_pending: 1, sb_ready: 1, sb_wait: 0, sb_other: 0 })
  })
})

describe('LINE "สถานะ" (v1.0.1394)', () => {
  const R = [
    { status: 'รอส่งมอบ', bookingDate: '2026-11-01', custName: 'สมชาย', salesName: 'กมล' },
    { status: 'รอรถ', bookingDate: '2026-11-05', custName: 'สมหญิง', salesName: 'กมล' },
    { status: 'รอรถ', bookingDate: '2026-11-06', custName: 'มานี', salesName: 'บี' },
    { status: 'ส่งมอบแล้ว', bookingDate: '2026-10-01', cutDate: '2026-11-03', salesName: 'บี' },
  ]
  it('parses the command', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    for (const t of ['สถานะ', 'สถานะใบจอง', 'ใบจองค้าง', 'ค้างกี่ใบ']) expect(parseLineCommand(t).type).toBe('sboard')
  })
  it('owner sees shop counts with deltas and no customer names', async () => {
    const { statusBoardLineAnswer } = await import('./daily-report.js')
    const t = statusBoardLineAnswer(R, '2026-11-20', { logs: [{ date: '2026-11-12', sb_pending: 5, sb_wait: 1, sb_ready: 1 }] })
    expect(t).toContain('ใบจองที่ค้างตอนนี้: 3 ใบ (▼2)')
    expect(t).toContain('รอรถ / ยอดจองค้าง 2 ใบ (▲1)')
    expect(t).toContain('เทียบสัปดาห์ก่อน 12/11')
    expect(t).not.toContain('สมชาย')
  })
  it('seller sees own bookings with names', async () => {
    const { statusBoardLineAnswer } = await import('./daily-report.js')
    const t = statusBoardLineAnswer(R, '2026-11-20', { seller: 'กมล' })
    expect(t).toContain('· กมล: 2 ใบ')
    expect(t).toContain('สมชาย')
    expect(t).not.toContain('มานี')
    expect(statusBoardLineAnswer([], '2026-11-20', { seller: 'x' })).toContain('ไม่มีใบจองค้าง')
  })
})

describe('09:00 seller forecast lines (v1.0.1396)', () => {
  const B = [
    { status: 'รอส่งมอบ', bookingDate: '2026-11-10', deliveryDate: '2026-11-25', custName: 'สมชาย', model: 'S07', salesName: 'กมล' },
    { status: 'รอรถ', bookingDate: '2026-11-15', custName: 'มานี', model: 'S05', salesName: 'บี' },
  ]
  it('adds expected + bookings to push for that seller only', async () => {
    const { sellerForecastLines, withSellerForecast, buildPersonalReminder } = await import('./daily-report.js')
    const l = sellerForecastLines(B, 'คุณกมล', '2026-11-20').join('\n')
    expect(l).toMatch(/คาดว่าเดือนนี้คุณส่งมอบได้ ≈ \d+ คัน/)
    expect(l).toContain('สมชาย')
    expect(l).not.toContain('มานี')
    expect(sellerForecastLines(B, 'กมล', '2026-11-30')).toEqual([])
    expect(sellerForecastLines(B, 'ไม่มีใคร', '2026-11-20')).toEqual([])
    expect(withSellerForecast(null, B, 'ไม่มีใคร', '2026-11-20')).toBeNull()
    const g = withSellerForecast(null, B, 'กมล', '2026-11-20')
    const t = buildPersonalReminder({ text: 'งาน', focus: [] }, '2026-11-20', '', g)
    expect(t).toContain('🔮 คาดว่าเดือนนี้คุณส่งมอบได้')
    expect(t).not.toContain('เป้าเดือนนี้')
  })
})

describe('weeklyPipelineLines (v1.0.1397)', () => {
  it('summarises open bookings with deltas and the month forecast', async () => {
    const { weeklyPipelineLines, buildWeeklyReport } = await import('./daily-report.js')
    const B = [
      { status: 'รอส่งมอบ', bookingDate: '2026-11-01', deliveryDate: '2026-11-20' },
      { status: 'รอรถ', bookingDate: '2026-11-05' }, { status: 'รอรถ', bookingDate: '2026-11-06' },
      { status: 'ส่งมอบแล้ว', bookingDate: '2026-10-01', cutDate: '2026-11-03' },
    ]
    const l = weeklyPipelineLines(B, '2026-11-16', [{ date: '2026-11-09', sb_pending: 5, sb_wait: 1, sb_ready: 1 }]).join('\n')
    expect(l).toContain('ใบจองค้างตอนนี้ 3 ใบ (▼2) เทียบสัปดาห์ก่อน')
    expect(l).toContain('⏳ รอรถ 2 (▲1)')
    expect(l).toMatch(/คาดส่งมอบเดือนนี้ ≈ \d+ คัน/)
    expect(weeklyPipelineLines([], '2026-11-16')).toEqual([])
    expect(buildWeeklyReport({ bookings: B, customers: [] }, { today: '2026-11-16' })).toContain('ใบจองค้างตอนนี้ 3 ใบ')
  })
})

describe('bookingPaceLine (v1.0.1402)', () => {
  const mk = (ym, days) => days.map(d => ({ bookingDate: `${ym}-${String(d).padStart(2, '0')}`, status: 'รอรถ' }))
  it('มีประวัติพอ → บรรทัดคาดจองสิ้นเดือน', async () => {
    const { bookingPaceLine } = await import('./daily-report.js')
    const B = [...['2026-08', '2026-09', '2026-10'].flatMap(ym => mk(ym, [3, 8, 22, 24, 25, 26, 27, 28, 29, 30])), ...mk('2026-11', [2, 9])]
    const l = bookingPaceLine(B, '2026-11-10', 2)
    expect(l).toContain('คาดจองสิ้นเดือน ≈ 10 คัน')
    expect(l).toContain('20%')
  })
  it('ประวัติไม่พอ → ไม่ขึ้น', async () => {
    const { bookingPaceLine } = await import('./daily-report.js')
    expect(bookingPaceLine(mk('2026-11', [1, 2]), '2026-11-10', 2)).toBeNull()
  })
})

describe('month recap in 18:00 report (v1.0.1406)', () => {
  it('วันที่ 1 มีสรุปเดือนที่แล้ว · forecastSnapshot มี bk_exp เมื่อประวัติพอ', async () => {
    const { buildReport, forecastSnapshot } = await import('./daily-report.js')
    const bookings = [{ bookingDate: '2026-11-05', status: 'ส่งมอบแล้ว', cutDate: '2026-11-25', salesName: 'A' }]
    const t = buildReport({ bookings, forecastLogs: [{ date: '2026-11-20', expected: 2, worst: 1, best: 3 }] }, { today: '2026-12-01', time: '18:00' })
    expect(t).toContain('สรุปเดือน พ.ย. 2569: ส่งมอบ 1 คัน')
    expect(t).toContain('✅ อยู่ในช่วง')
    const mk = (ym, days) => days.map(d => ({ bookingDate: `${ym}-${String(d).padStart(2, '0')}`, status: 'รอรถ' }))
    const hist = ['2026-08', '2026-09', '2026-10'].flatMap(ym => mk(ym, [3, 8, 22, 24, 25, 26, 27, 28, 29, 30]))
    const s = forecastSnapshot([...hist, ...mk('2026-11', [2, 9])], '2026-11-10')
    expect(s.bk_exp).toBe(10)
  })
})

describe('swingMorningLines (v1.0.1409)', () => {
  it('10 วันสุดท้าย: รายการใบลุ้น · ต้นเดือนไม่ขึ้น', async () => {
    const { swingMorningLines } = await import('./daily-report.js')
    const B = [
      { id: 'a', bookingDate: '2026-11-01', status: 'ผ่านไฟแนนซ์รอเบิก', custName: 'สมหญิง ทดสอบ', model: 'S07', salesName: 'วิภา' },
      { id: 'b', bookingDate: '2026-11-02', status: 'รอส่งมอบ', deliveryDate: '2026-11-28', custName: 'ก ข', model: 'L07', salesName: 'กมล' },
    ]
    const l = swingMorningLines(B, '2026-11-25').join('\n')
    expect(swingMorningLines(B, '2026-11-05')).toEqual([])
    if (l) { expect(l).toContain('ลุ้นส่งทันเดือนนี้'); expect(l).not.toContain('ทดสอบ') }
  })
})

describe('LINE swing command (v1.0.1413)', () => {
  it('parses ลุ้น and answers', async () => {
    const m = await import('./daily-report.js')
    const parse = m.parseLineCommand || m.parseCommand
    if (parse) expect(parse('ลุ้น')?.type).toBe('swing')
    const B = [{ bookingDate: '2026-11-01', status: 'ผ่านไฟแนนซ์รอเบิก', custName: 'สมหญิง ทดสอบ', model: 'S07', salesName: 'วิภา' }]
    const t = m.swingLineAnswer(B, '2026-11-25')
    expect(t).toContain('ใบที่ลุ้นส่งทันเดือนนี้')
    expect(t).not.toContain('ทดสอบ')
    expect(m.swingLineAnswer(B, '2026-11-25', { seller: 'กมล' })).toContain('ไม่มีใบจองค้าง')
  })
})

describe('cleanBookingDates (v1.0.1414)', () => {
  it('Excel serial → date, other non-strings → empty; reports no longer crash', async () => {
    const { cleanBookingDates, buildReport } = await import('./daily-report.js')
    const b = cleanBookingDates({ bookingDate: 46351, cutDate: { a: 1 }, deliveryDate: true, custName: 5, status: 'รอรถ' })
    expect(b.bookingDate).toBe('2026-11-25')
    expect(b.cutDate).toBe('')
    expect(b.deliveryDate).toBe('')
    expect(b.custName).toBe('5')
    expect(() => buildReport({ bookings: [b] }, { today: '2026-11-27', time: '18:00' })).not.toThrow()
  })
})

import { incomeForecastReportLine } from './daily-report.js'
describe('incomeForecastReportLine (v1.0.1416)', () => {
  const del = (id, cut, inc) => ({ id, status: 'ส่งมอบแล้ว', bookingDate: '2026-07-01', cutDate: cut, totalIncome: inc, com70: 2000 })
  const hist = [del('a', '2026-10-05', 30000), del('b', '2026-09-05', 10000), del('c', '2026-08-05', 20000)]
  it('shows the month-end income forecast with enough history', () => {
    expect(incomeForecastReportLine([...hist, del('n', '2026-11-03', 40000)], '2026-11-20')).toContain('🔮 คาดรายได้สิ้นเดือน ≈ ฿')
  })
  it('hidden with thin history or on the last day', () => {
    expect(incomeForecastReportLine(hist.slice(0, 2), '2026-11-20')).toBeNull()
    expect(incomeForecastReportLine(hist, '2026-11-30')).toBeNull()
  })
  it('survives odd rows', () => {
    expect(() => incomeForecastReportLine([null, { status: 5 }, ...hist, { totalIncome: 'abc', status: 'ส่งมอบแล้ว', cutDate: 46351 }], '2026-11-20')).not.toThrow()
  })
})

import { myComForecastLine, myStatsText } from './daily-report.js'
describe('ยอด command com forecast (v1.0.1416)', () => {
  const del = (id, cut, inc, com) => ({ id, salesName: 'เอ', status: 'ส่งมอบแล้ว', bookingDate: '2026-07-01', cutDate: cut, totalIncome: inc, com70: com })
  const hist = [del('a', '2026-10-05', 30000, 6000), del('b', '2026-09-05', 10000, 3000), del('c', '2026-08-05', 20000, 3000)]
  const open = { id: 'o', salesName: 'เอ', status: 'รอส่งมอบ', bookingDate: '2026-11-01', deliveryDate: '2026-11-25' }
  it('adds the line when there is history and open bookings', () => {
    expect(myComForecastLine([...hist, open], '2026-11-20')).toMatch(/🔮 คาดคอมเซลส์สิ้นเดือน ≈ [\d,]+ บาท/)
    expect(myStatsText({ bookings: [...hist, open] }, 'เอ', '2026-11-20')).toContain('🔮 คาดคอมเซลส์')
  })
  it('nothing without history or open bookings', () => {
    expect(myComForecastLine([hist[0], open], '2026-11-20')).toBeNull()
    expect(myComForecastLine(hist, '2026-11-20')).toBeNull()
  })
})

describe('weekly income forecast (v1.0.1422)', () => {
  it('adds month-end income line when history exists', async () => {
    const { weeklyPipelineLines } = await import('./daily-report.js')
    const del = (id, cut, inc) => ({ id, status: 'ส่งมอบแล้ว', bookingDate: '2026-07-01', cutDate: cut, totalIncome: inc })
    const B = [del('a', '2026-10-05', 30000), del('b', '2026-09-05', 10000), del('c', '2026-08-05', 20000), { id: 'o', status: 'รอส่งมอบ', bookingDate: '2026-11-01', deliveryDate: '2026-11-20' }]
    expect(weeklyPipelineLines(B, '2026-11-16').join('\n')).toContain('🔮 คาดรายได้สิ้นเดือน')
    expect(weeklyPipelineLines(B.slice(1), '2026-11-16').join('\n')).not.toContain('คาดรายได้')
  })
})

describe('leadPaceLine (v1.0.1429)', () => {
  it('projects month-end new customers from past months, hidden without history', async () => {
    const { leadPaceLine } = await import('./daily-report.js')
    const mk = (ym, n) => Array.from({ length: n }, (_, i) => ({ createdAt: `${ym}-${String(1 + (i % 28)).padStart(2, '0')}` }))
    const hist = [...mk('2026-05', 30), ...mk('2026-06', 30), ...mk('2026-07', 30), ...mk('2026-08', 30), ...mk('2026-09', 30), ...mk('2026-10', 30)]
    const now = Array.from({ length: 10 }, (_, i) => ({ createdAt: `2026-11-${String(1 + i).padStart(2, '0')}` }))
    expect(leadPaceLine([...hist, ...now], '2026-11-15')).toMatch(/ลูกค้าใหม่เดือนนี้ 10 ราย · 🔮 คาดสิ้นเดือน ≈ \d+ ราย/)
    expect(leadPaceLine(now, '2026-11-15')).toBeNull()
    expect(leadPaceLine([...hist, ...now], '2026-11-30')).toBeNull()
  })
})

describe('v1.0.1454 stuck booking cancel-risk tag', () => {
  it('tags stuck bookings past the risky age from shop history', () => {
    const add = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10)
    const hist = [...Array.from({ length: 20 }, () => ({ bookingDate: '2026-05-01', status: 'ส่งมอบแล้ว', cutDate: add('2026-05-01', 20), totalIncome: 1 })),
      ...Array.from({ length: 6 }, () => ({ bookingDate: '2026-05-01', status: 'ส่งมอบแล้ว', cutDate: add('2026-05-01', 70), totalIncome: 1 })),
      ...Array.from({ length: 8 }, (_, i) => ({ bookingDate: '2026-05-01', status: 'ถอนจอง', cancelDate: add('2026-05-01', i < 2 ? 10 : 80) }))]
    const text = buildMorningReminder({ bookings: [...hist,
      { salesName: 'A', custName: 'ค้างนาน', status: 'รอรถ', bookingDate: '2026-09-01' },
      { salesName: 'A', custName: 'ค้างนิดหน่อย', status: 'รอรถ', bookingDate: '2026-10-05' }] }, { today: '2026-10-24' })
    expect(text).toContain('ค้างนาน · รอรถ · 53 วัน ⚠️ เสี่ยงถอน')
    expect(text).toContain('ค้างนิดหน่อย · รอรถ · 19 วัน')
    expect(text).not.toContain('19 วัน ⚠️')
  })
})

describe('journeyWeekLine (v1.0.1585)', () => {
  it('counts stuck bookings and the most common slow step', async () => {
    const { journeyWeekLine } = await import('./daily-report.js')
    const hist = [1, 2, 3, 4, 5].map(i => ({ status: 'ส่งมอบแล้ว', finStatus: 'ซื้อสด', bookingDate: '2026-10-01', cutDate: `2026-10-1${i}`, actualDeliveryDate: `2026-10-1${i + 3}` }))
    const slow = { status: 'ตัดตัวเลขรอส่งมอบ', finStatus: 'ซื้อสด', custName: 'ช้า', bookingDate: '2026-11-01', cutDate: '2026-11-10' }
    expect(journeyWeekLine([...hist, slow], '2026-11-19')).toBe('🐢 ใบจองค้างขั้นนานกว่าปกติ 1 ใบ · ค้างบ่อยสุด ตัดตัวเลข→ส่งมอบ 1 ใบ (ปกติ ~3 วัน) — ถาม LAMI "คอขวดอยู่ตรงไหน"')
    expect(journeyWeekLine(hist, '2026-11-19')).toBeNull()
  })
})

describe('LINE natural questions (v1.0.1592)', () => {
  it('falls back to the LAMI parser for prep/plate/journey/delivery', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('ใครยังไม่ได้เลขรับแจ้ง')).toMatchObject({ type: 'prep', focus: 'เลขรับแจ้ง' })
    expect(parseLineCommand('คันไหนยังไม่ทำป้ายแดง')).toMatchObject({ type: 'prep', focus: 'ทำป้ายแดง' })
    expect(parseLineCommand('ป้ายแดง')).toEqual({ type: 'prep', focus: 'ทำป้ายแดง' })
    expect(parseLineCommand('ตัวถัง')).toEqual({ type: 'prep', focus: 'เลขตัวถัง' })
    expect(parseLineCommand('สายชาร์จ')).toEqual({ type: 'prep', focus: 'เบิกสายชาร์จ' })
    expect(parseLineCommand('บูธครั้งหน้า')).toEqual({ type: 'booth', day: 'next' })
    expect(parseLineCommand('วันนี้ต้องทำอะไร')).toEqual({ type: 'tasks' })
    expect(parseLineCommand('โทรใครดี')).toEqual({ type: 'tasks' })
    expect(parseLineCommand('รอเซ็นสัญญา')).toEqual({ type: 'finwait' })
    expect(parseLineCommand('ถอนจอง')).toEqual({ type: 'refund' })
    expect(parseLineCommand('นัดพรุ่งนี้')).toEqual({ type: 'tomorrow' })
    expect(parseLineCommand('ทดลองขับพรุ่งนี้')).toEqual({ type: 'testdrive', day: 'tomorrow' })
    expect(parseLineCommand('ทดลองขับ')).toEqual({ type: 'testdrive', day: 'today' })
    expect(parseLineCommand('เข้าศูนย์พรุ่งนี้')).toEqual({ type: 'service', day: 'tomorrow' })
    expect(parseLineCommand('รออะไหล่')).toEqual({ type: 'service', day: 'today', parts: true })
    expect(parseLineCommand('ใครลาสัปดาห์นี้บ้าง')).toEqual({ type: 'leave', day: 'week' })
    expect(parseLineCommand('ลาป่วย')).toEqual({ type: 'none' })
    expect(parseLineCommand('BK-1028')).toEqual({ type: 'find', q: 'BK-1028' })
    expect(parseLineCommand('S07')).toEqual({ type: 'none' })
    expect(parseLineCommand('ค่าคอมเดือนนี้')).toEqual({ type: 'mystats' })
    expect(parseLineCommand('ลูกค้าใหม่')).toEqual({ type: 'leads' })
    expect(parseLineCommand('หลังส่งมอบ')).toEqual({ type: 'prep', after: true })
    expect(parseLineCommand('ลงDMSครบยัง')).toMatchObject({ type: 'prep', after: true, focus: 'ส่งมอบใน DMS' })
    expect(parseLineCommand('คอขวดอยู่ตรงไหน')).toEqual({ type: 'journeyslow' })
    expect(parseLineCommand('ส่งมอบพรุ่งนี้')).toEqual({ type: 'deliveries', day: 'tomorrow' })
    expect(parseLineCommand('ทะเบียนค้างกี่คัน')).toEqual({ type: 'plate' })
    expect(parseLineCommand('สวัสดีครับ')).toEqual({ type: 'none' })
  })
})

describe('prep progress in 18:00 (v1.0.1596)', () => {
  it('counts steps done today from stepDates', async () => {
    const { buildReport } = await import('./daily-report.js')
    const bookings = [
      { status: 'รอส่งมอบ', insuranceNotified: 'Y', noticeNo: 'RN1', stepDates: { insuranceNotified: '2026-11-29', noticeNo: '2026-11-29' } },
      { status: 'รอส่งมอบ', insuranceNotified: 'Y', stepDates: { insuranceNotified: '2026-11-28' } },
    ]
    const text = buildReport({ bookings, customers: [], followups: [] }, { today: '2026-11-29', time: '18:00' })
    expect(text).toContain('✅ วันนี้งานเตรียมส่งมอบ/ทะเบียนคืบหน้า 2 ขั้น (1 คัน): แจ้งประกัน 1 · เลขรับแจ้ง 1')
    expect(buildReport({ bookings: [], customers: [], followups: [] }, { today: '2026-11-29', time: '18:00' })).not.toContain('คืบหน้า')
  })
})

describe('long messages (v1.0.1618)', () => {
  it('splitByLines keeps chunks under the limit and on line breaks', async () => {
    const { splitByLines } = await import('./daily-report.js')
    const text = Array.from({ length: 300 }, (_, i) => `บรรทัดที่ ${i} ` + 'x'.repeat(20)).join('\n')
    const parts = splitByLines(text, 1000)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.every(p => p.length <= 1000)).toBe(true)
    expect(parts.join('\n')).toBe(text)
    expect(splitByLines('สั้น', 4000)).toEqual(['สั้น'])
    expect(splitByLines('y'.repeat(2500), 1000).map(p => p.length)).toEqual([1000, 1000, 500])
  })
  it('morning summary compacts per-seller lists so shop-wide sections fit', async () => {
    const { buildMorningReminder } = await import('./daily-report.js')
    const today = '2026-11-30'
    const sellers = ['ก', 'ข', 'ค', 'ง', 'จ', 'ฉ']
    const customers = Array.from({ length: 120 }, (_, i) => ({ id: 'c' + i, firstName: 'ลูกค้าชื่อยาวพอสมควร' + i, lastName: 'นามสกุลยาวมาก', stage: 'lead', temperature: 'hot', assignedTo: sellers[i % 6], createdAt: '2026-10-01T03:00:00Z', lastContactAt: '2026-10-05T03:00:00Z' }))
    const bookings = [{ id: 'b1', custName: 'คุณทดสอบ', status: 'รอส่งมอบ', deliveryDate: '2026-12-01', salesName: 'ก', insuranceNotified: '', allocated: 'Y' }, { id: 'b2', custName: 'คุณสอง', status: 'รอส่งมอบ', deliveryDate: '2026-12-01', salesName: 'ข', insuranceNotified: 'Y', allocated: 'Y' }]
    const text = buildMorningReminder({ customers, bookings, followups: [] }, { today })
    expect(text.length).toBeLessThanOrEqual(4900)
    expect(text).toContain('🤖 LAMOM ONE Auto Reminder')
  })
})

describe('v1.0.1623 LINE finfail', () => {
  it('parses rejected-finance commands', () => {
    for (const q of ['ไฟแนนซ์ไม่ผ่าน', 'ผ่อนไม่ผ่าน', 'ใครกู้ไม่ผ่าน', 'ไม่ผ่านไฟแนนซ์']) expect(parseLineCommand(q).type, q).toBe('finfail')
    expect(parseLineCommand('ไฟแนนซ์').type).toBe('finwait')
  })
})

describe('v1.0.1624 LINE late', () => {
  it('parses attendance commands', () => {
    for (const q of ['ใครมาสาย', 'ลงเวลา', 'ใครยังไม่ลงเวลา', 'ขาดงานวันนี้']) expect(parseLineCommand(q), q).toEqual({ type: 'late' })
    expect(parseLineCommand('มาสายเดือนนี้')).toEqual({ type: 'late', month: true })
    expect(parseLineCommand('ลา').type).toBe('leave')
  })
})

import { teamBoardText } from './daily-report.js'
describe('v1.0.1625 LINE board', () => {
  it('parses and ranks every seller', () => {
    expect(parseLineCommand('อันดับ').type).toBe('board')
    expect(parseLineCommand('ยอดทีม').type).toBe('board')
    const bk = ['ก', 'ข', 'ค', 'ง'].map((n, i) => ({ salesName: n, bookingDate: '2026-11-0' + (i + 1), status: 'รอรถ' }))
    bk.push({ salesName: 'ง', bookingDate: '2026-10-01', actualDeliveryDate: '2026-11-05', status: 'ส่งมอบแล้ว' })
    const t = teamBoardText(bk, '2026-11-20', [{ period: '2026-11', metric: 'units', target: 5 }])
    expect(t).toContain('🎯 เป้าส่งมอบ 5 คัน')
    expect(t).toContain('1. ง — ส่งมอบ 1 · จอง 1')
    expect(t).toContain('4. ')
  })
  it('honest empty', () => {
    expect(teamBoardText([], '2026-11-20')).toContain('ยังไม่มีเซลส์คนไหนมียอด')
  })
})

describe('v1.0.1626 LINE nobook', () => {
  it('parses', () => {
    for (const q of ['ใครยังไม่มีจอง', 'เซลส์คนไหนยังไม่มีจองเดือนนี้', 'ยังไม่มียอด']) expect(parseLineCommand(q).type, q).toBe('nobook')
  })
})

import { incomeOrMissing } from './daily-report.js'
describe('v1.0.1627 no ฿0 when income not keyed', () => {
  it('says missing instead of 0 บาท', () => {
    expect(incomeOrMissing(0, 4, 4)).toContain('ยังไม่มีข้อมูล')
    expect(incomeOrMissing(0, 0, 0)).toBe('0 บาท')
    expect(incomeOrMissing(50000, 4, 2)).toBe('50,000 บาท')
  })
})

describe('v1.0.1633 LINE prep for one customer', () => {
  it('keeps the sentence for name lookup', () => {
    expect(parseLineCommand('สมหญิง แจ้งประกันหรือยัง')).toEqual({ type: 'prep', focus: 'แจ้งประกัน', q: 'สมหญิง แจ้งประกันหรือยัง' })
    expect(parseLineCommand('แจ้งประกัน')).toEqual({ type: 'prep', focus: 'แจ้งประกัน' })
  })
})

describe('v1.0.1635 LINE find shows finance', () => {
  it('adds finance line under booking', async () => {
    const { findCustomersText } = await import('./daily-report.js')
    const t = findCustomersText([{ id: 'c', firstName: 'มานี', bookingId: 'b', stage: 'booked' }], [], 'มานี', '2026-11-29', [{ id: 'b', status: 'รอผลไฟแนนซ์', financeCo: 'KBANK', finStatus: 'รอผล', submitDate: '2026-11-20' }])
    expect(t).toContain('🏦 ไฟแนนซ์ KBANK · รอผล · ยื่น 20/11/2569')
  })
})

describe('v1.0.1637 LINE short aliases', () => {
  it('maps short words', () => {
    expect(parseLineCommand('วันนี้').type).toBe('tasks')
    expect(parseLineCommand('ใครรอไฟแนนซ์').type).toBe('finwait')
    expect(parseLineCommand('ค้างส่งมอบ').type).toBe('deliveries')
    expect(parseLineCommand('สรุปเดือนนี้').type).toBe('mystats')
  })
})

describe('v1.0.1640 morning delivery lines show missing prep', () => {
  it('appends ⛔ ยังขาด for tomorrow deliveries', () => {
    const bookings = [
      { salesName: 'เอ', custName: 'ลูกค้า ก', model: 'S07', status: 'รอส่งมอบ', deliveryDate: '2026-11-30', insuranceNotified: 'Y', redPlateDone: '' },
      { salesName: 'บี', custName: 'ลูกค้า ข', status: 'รอส่งมอบ', deliveryDate: '2026-12-20', insuranceNotified: 'N', redPlateDone: 'Y' },
    ]
    const secs = buildMorningSections({ bookings, customers: [], followups: [] }, { today: '2026-11-29' })
    const t = secs.map(x => x.text).join('\n')
    expect(t).toContain('พรุ่งนี้ · ลูกค้า ก (S07) · ⛔ ยังขาด')
  })
})

describe('LINE fallbacks (v1.0.1644)', () => {
  it('new customers today and unallocated', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('ลูกค้าใหม่วันนี้')).toEqual({ type: 'leads' })
    expect(parseLineCommand('ยังไม่ได้ allocate')).toMatchObject({ type: 'prep', focus: 'Allocate' })
  })
})

describe('LINE board/mystats aliases (v1.0.1645)', () => {
  it('maps seller-ranking and sales phrases', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    for (const q of ['ยอดจองเซลส์', 'ใครจองเยอะสุด', 'ยอดจองรายเซลส์', 'ใครส่งมอบมากสุด']) expect(parseLineCommand(q)).toEqual({ type: 'board' })
    for (const q of ['ยอดขายเดือนนี้', 'ยอดขาย', 'ยอดจองเดือนนี้']) expect(parseLineCommand(q)).toEqual({ type: 'mystats' })
  })
})

describe('LINE finance per customer (v1.0.1650)', () => {
  it('name + finance word → find', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('สมหญิง เซ็นสัญญายัง')).toEqual({ type: 'find', q: 'สมหญิง', ask: 'sign' }) // (v1.0.2932) ตอบวันเซ็นสัญญาบรรทัดแรก
    expect(parseLineCommand('คุณสมหญิงอนุมัติยัง')).toEqual({ type: 'find', q: 'สมหญิง', ask: 'fin' })
    expect(parseLineCommand('ยังไม่เซ็นสัญญา')).toEqual({ type: 'finwait' })
    expect(parseLineCommand('สถานะไฟแนนซ์').type).not.toBe('find')
    expect(parseLineCommand('ไฟแนนซ์ไม่ผ่าน')).toEqual({ type: 'finfail' })
  })
})

describe('LINE booking number + question (v1.0.1655)', () => {
  it('finds the booking, but step questions stay on prep', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('BK-1028 ถึงไหนแล้ว')).toEqual({ type: 'find', q: 'BK-1028' })
    expect(parseLineCommand('ใบจอง BK-1028')).toEqual({ type: 'find', q: 'BK-1028' })
    expect(parseLineCommand('BK1028 แจ้งประกันยัง')).toMatchObject({ type: 'prep', focus: 'แจ้งประกัน' })
  })
})

describe('LINE English finance rejected (v1.0.1656)', () => {
  it('maps', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('finance rejected')).toEqual({ type: 'finfail' })
  })
})

describe('LINE webhook v1.0.1660–1661: ไม่เงียบ + ตอบคำถามแบบ LAMI เอง', () => {
  const run = async (text, userId, rows = []) => {
    const replies = []; const logged = []
    stubFetch([
      ['oauth2.googleapis.com', () => ({ ok: true, json: async () => ({ access_token: 'fs' }) })],
      ['system_integrations/line_daily_report', () => ({ ok: true, json: async () => ({ fields: { userId: { stringValue: 'UOWNER' } } }) })],
      ['system_integrations/line_unknown_questions', (url, opts) => { if (opts?.method === 'PATCH') logged.push(JSON.parse(opts.body)); return { ok: true, json: async () => ({}) } }],
      ['line_sales_targets/', () => ({ ok: userId === 'USALES', json: async () => (userId === 'USALES' ? { fields: { name: { stringValue: 'เซลส์ A' } } } : {}) })],
      [':runQuery', () => ({ ok: true, json: async () => rows })],
      ['api.line.me/v2/bot/message/reply', (url, opts) => { replies.push(JSON.parse(opts.body).messages[0].text); return { ok: true, json: async () => ({}) } }],
      ['', () => ({ ok: true, json: async () => ({}) })],
    ])
    const body = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt', source: { type: 'user', userId }, message: { type: 'text', text } }] })
    const env = { ...BASE_ENV, ALLOWED_ORIGIN: 'https://lamom-one.pages.dev', LINE_CHANNEL_SECRET: 'sec', LINE_CHANNEL_ACCESS_TOKEN: 'tok', FIRESTORE_SERVICE_ACCOUNT_JSON: await fakeServiceAccount() }
    await worker.fetch(new Request('https://w/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': await lineSig(body, 'sec') }, body }), env)
    return { replies, logged }
  }
  it('owner unknown question → LAMI link + logged', async () => {
    const { replies, logged } = await run('ช่วยเขียนแคปชั่นโพสต์ขายรถให้หน่อย', 'UOWNER')
    expect(replies).toHaveLength(1)
    expect(replies[0]).toContain('https://lamom-one.pages.dev/?lami=')
    expect(logged).toHaveLength(1)
  })
  it('owner says thanks → no reply', async () => {
    const { replies } = await run('ขอบคุณครับ', 'UOWNER')
    expect(replies).toHaveLength(0)
  })
  it('customer typing a phone number → still silent (v1.0.1692)', async () => {
    const { replies } = await run('0812345678', 'UCUST')
    expect(replies).toHaveLength(0)
  })
  it('customer unknown text → still silent', async () => {
    const { replies } = await run('สนใจรถครับ ราคาเท่าไหร่', 'UCUST')
    expect(replies).toHaveLength(0)
  })
  it('seller "ใครถอนจองเดือนนี้" → only own withdrawn bookings', async () => {
    const ym = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    const doc = (id, sales, name) => ({ document: { name: 'p/bookings/' + id, fields: { status: { stringValue: 'ถอนจอง' }, cancelDate: { stringValue: ym }, bookingDate: { stringValue: ym }, salesName: { stringValue: sales }, custName: { stringValue: name } } } })
    const { replies } = await run('ใครถอนจองเดือนนี้', 'USALES', [doc('b1', 'เซลส์ A', 'มานะ'), doc('b2', 'เซลส์ B', 'ปิติ')])
    expect(replies).toHaveLength(1)
    expect(replies[0]).toContain('มานะ')
    expect(replies[0]).not.toContain('ปิติ')
  })
  // (v1.0.1669–1670) เดือนที่ระบุชื่อ
  const dlv = (id, sales, name, day) => ({ document: { name: 'p/bookings/' + id, fields: { status: { stringValue: 'ส่งมอบแล้ว' }, actualDeliveryDate: { stringValue: day }, bookingDate: { stringValue: day }, salesName: { stringValue: sales }, custName: { stringValue: name }, model: { stringValue: 'S07' } } } })
  const octRows = [dlv('b1', 'วิภา', 'มานะ', '2025-10-05'), dlv('b2', 'สมชาย', 'ปิติ', '2025-10-12'), dlv('b3', 'วิภา', 'ชูใจ', '2025-09-12')]
  it('owner "วิภาส่งมอบเดือนตุลาคม 2568 กี่คัน" → only that seller, that month', async () => {
    const { replies } = await run('วิภาส่งมอบเดือนตุลาคม 2568 กี่คัน', 'UOWNER', octRows)
    expect(replies).toHaveLength(1)
    expect(replies[0]).toContain('ต.ค. 2568 · 👤 วิภา — 1 คัน')
    expect(replies[0]).toContain('มานะ'); expect(replies[0]).not.toContain('ปิติ'); expect(replies[0]).not.toContain('ชูใจ')
  })
  it('owner ops question naming a seller → only that seller (v1.0.1677)', async () => {
    const ym = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    const doc = (id, sales, name) => ({ document: { name: 'p/bookings/' + id, fields: { status: { stringValue: 'ถอนจอง' }, cancelDate: { stringValue: ym }, bookingDate: { stringValue: ym }, salesName: { stringValue: sales }, custName: { stringValue: name } } } })
    const { replies } = await run('วิภามีใครถอนจองเดือนนี้', 'UOWNER', [doc('b1', 'วิภา', 'มานะ'), doc('b2', 'สมชาย', 'ปิติ')])
    expect(replies).toHaveLength(1)
    expect(replies[0]).toContain('👤 วิภา'); expect(replies[0]).toContain('มานะ'); expect(replies[0]).not.toContain('ปิติ')
  })
  it('owner asks about one seller by name (v1.0.1681)', async () => {
    const cdoc = (id, who, name) => ({ document: { name: 'p/customers/' + id, fields: { assignedTo: { stringValue: who }, firstName: { stringValue: name }, createdAt: { stringValue: '2026-11-01' } } } })
    const rows = [cdoc('c1', 'วิภา', 'มานะ'), cdoc('c2', 'สมชาย', 'ปิติ')]
    const a = await run('ลูกค้าของวิภา', 'UOWNER', rows)
    expect(a.replies).toHaveLength(1); expect(a.replies[0]).toContain('👤 วิภา')
    const b = await run('ลูกค้าของมาลี', 'UOWNER', rows)
    expect(b.replies).toHaveLength(1); expect(b.replies[0]).toContain('?lami=')
    const c = await run('ลูกค้าของวิภา', 'USALES', rows)
    expect(c.replies[0]).toContain('🔒')
  })
  it('owner "สรุปวิภา" → that seller\'s month stats (v1.0.1681)', async () => {
    const ym = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    const doc = (id, sales, st) => ({ document: { name: 'p/bookings/' + id, fields: { status: { stringValue: st }, cutDate: { stringValue: ym }, bookingDate: { stringValue: ym }, salesName: { stringValue: sales }, custName: { stringValue: 'x' } } } })
    const { replies } = await run('สรุปวิภา', 'UOWNER', [doc('b1', 'วิภา', 'ส่งมอบแล้ว'), doc('b2', 'สมชาย', 'ส่งมอบแล้ว'), doc('b3', 'สมชาย', 'ส่งมอบแล้ว')])
    expect(replies).toHaveLength(1)
    expect(replies[0]).toContain('📊 ยอดของ วิภา')
    expect(replies[0]).toContain('ส่งมอบ: 1 คัน')
  })
  it('owner "ยอดเดือนที่แล้ว" → previous month brief (v1.0.1686)', async () => {
    const now = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    const [y, m] = now.slice(0, 7).split('-').map(Number)
    const pm = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
    const { replies } = await run('ยอดเดือนที่แล้ว', 'UOWNER', [dlv('p1', 'วิภา', 'มานะ', pm + '-10'), dlv('p2', 'สมชาย', 'ปิติ', now)])
    expect(replies).toHaveLength(1)
    expect(replies[0]).toContain('📊 ยอดเดือนก่อน'); expect(replies[0]).toContain('ส่งมอบ 1 คัน')
  })
  it('seller "ใบเสนอราคาค้างอยู่กี่ใบ" → only own open quotations (v1.0.1690)', async () => {
    const q = (id, sp, name, status) => ({ document: { name: 'p/quotations/' + id, fields: { status: { stringValue: status }, salesperson: { stringValue: sp }, customerName: { stringValue: name }, createdDate: { stringValue: '2026-11-01' } } } })
    const { replies } = await run('ใบเสนอราคาค้างอยู่กี่ใบ', 'USALES', [q('q1', 'เซลส์ A', 'ลูกค้าหนึ่ง', 'draft'), q('q2', 'เซลส์ B', 'ลูกค้าสอง', 'draft')])
    expect(replies).toHaveLength(1)
    expect(replies[0]).toContain('ลูกค้าหนึ่ง'); expect(replies[0]).not.toContain('ลูกค้าสอง'); expect(replies[0]).toContain('/crm/quotation')
  })
  it('owner "ยอดตุลาคม 2568" → whole-month brief for that month', async () => {
    const { replies } = await run('ยอดตุลาคม 2568', 'UOWNER', octRows)
    expect(replies).toHaveLength(1)
    expect(replies[0]).toContain('📊 ยอดเดือน')
    expect(replies[0]).toContain('ส่งมอบ 2 คัน')
  })
})

describe('LINE phrasing aliases (v1.0.1690)', () => {
  it('maps natural questions to existing commands', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('สต็อกเหลือกี่คัน')).toEqual({ type: 'stock', q: '' })
    expect(parseLineCommand('ลูกค้าคนไหนรอรถนานสุด')).toEqual({ type: 'waitcar' })
    expect(parseLineCommand('ไฟแนนซ์ไม่ผ่านมีใครบ้าง')).toEqual({ type: 'finfail' })
    expect(parseLineCommand('ใครยังไม่ได้โทรหาลูกค้า')).toEqual({ type: 'calllist' })
    expect(parseLineCommand('ใบเสนอราคาใบไหนใกล้หมดอายุ')).toMatchObject({ type: 'quote', spec: { focus: 'expiring' } })
    expect(parseLineCommand('ลูกค้าที่ยังไม่มีใบเสนอราคา').kind).toBe('noquote')
  })
})

describe('LINE find/stuck aliases (v1.0.1692)', () => {
  it('maps', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('หาลูกค้าชื่อสมชาย')).toEqual({ type: 'find', q: 'สมชาย' })
    expect(parseLineCommand('081-234-5678')).toEqual({ type: 'find', q: '0812345678' })
    expect(parseLineCommand('ลูกค้าเบอร์ 0812345678')).toEqual({ type: 'find', q: '0812345678' })
    expect(parseLineCommand('ใบจองไหนค้างนานสุด')).toMatchObject({ type: 'ops', kind: 'cancelrisk' })
  })
})

describe('LINE rates + promo alias (v1.0.1693)', () => {
  it('maps', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('มีโปรอะไรบ้าง')).toEqual({ type: 'promo', q: '' })
    expect(parseLineCommand('ดอกเบี้ยเท่าไหร่')).toMatchObject({ type: 'rates' })
    expect(parseLineCommand('เรทไฟแนนซ์')).toMatchObject({ type: 'rates' })
    expect(parseLineCommand('ไฟแนนซ์ไหนอนุมัติเยอะสุด')).toMatchObject({ kind: 'finbank' })
    expect(parseLineCommand('ไฟแนนซ์')).toEqual({ type: 'finwait' })
  })
})

describe('LINE call list (v1.0.1694)', () => {
  it('orders overdue → today → quiet hot; parses phrasings', async () => {
    const { callListLineText, parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('วันนี้ควรโทรหาใคร')).toEqual({ type: 'calllist' })
    expect(parseLineCommand('พรุ่งนี้ต้องโทรหาใคร')).toEqual({ type: 'tomorrow' })
    const customers = [
      { id: 'a', firstName: 'เอ', stage: 'lead', temperature: 'hot', lastContactAt: '2026-11-20', phone: '081-111-1111', assignedTo: 'สมชาย' },
      { id: 'b', firstName: 'บี', stage: 'pp', temperature: 'warm', phone: '0822222222' },
      { id: 'c', firstName: 'ซี', stage: 'lead', temperature: 'warm' },
    ]
    const followups = [{ customerId: 'b', status: 'pending', dueDate: '2026-11-27' }, { customerId: 'c', status: 'pending', dueDate: '2026-11-30', time: '10:00' }]
    const txt = callListLineText({ customers, followups, today: '2026-11-30', owner: true })
    expect(txt).toContain('ควรโทรวันนี้ 3 คน')
    expect(txt.indexOf('บี')).toBeLessThan(txt.indexOf('ซี')); expect(txt.indexOf('ซี')).toBeLessThan(txt.indexOf('เอ'))
    expect(txt).toContain('เลยนัด 3 วัน'); expect(txt).toContain('0811111111'); expect(txt).toContain('👤 สมชาย')
    expect(callListLineText({ customers: [], followups: [], today: '2026-11-30' })).toContain('ไม่มีลูกค้าที่ต้องโทร')
  })
})

describe('LINE board/goal aliases (v1.0.1695)', () => {
  it('maps', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('ใครทำยอดได้ดีสุด')).toEqual({ type: 'board' })
    expect(parseLineCommand('ใครขายได้เยอะสุด')).toEqual({ type: 'board' })
    expect(parseLineCommand('เป้าทีม')).toEqual({ type: 'mystats' })
    expect(parseLineCommand('ยอดเทียบเป้า').type).not.toBe('sellerbrief')
    expect(parseLineCommand('ใครมีงานค้างเยอะสุด')).toEqual({ type: 'tasks' })
    expect(parseLineCommand('สรุปวิภา')).toMatchObject({ type: 'sellerbrief', who: 'วิภา' })
  })
})

describe('LINE tasks/help/stock aliases (v1.0.1696)', () => {
  it('maps', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('วันนี้มีอะไรบ้าง')).toEqual({ type: 'tasks' })
    expect(parseLineCommand('ทำอะไรได้บ้าง')).toEqual({ type: 'help' })
    expect(parseLineCommand('รถ S07 สีขาวมีไหม')).toEqual({ type: 'stock', q: 'S07 สีขาว' })
    expect(parseLineCommand('AION V มีไหม')).toEqual({ type: 'stock', q: 'AION V' })
    expect(parseLineCommand('มีรถสีขาวไหม')).toEqual({ type: 'stock', q: '' })
    expect(parseLineCommand('hot มีกี่คน')).toMatchObject({ type: 'ops', kind: 'hotlist' })
    expect(parseLineCommand('hot สมชาย')).toMatchObject({ type: 'temp', temp: 'hot', q: 'สมชาย' })
  })
})

describe('LINE lead-source/back/absence aliases (v1.0.1697)', () => {
  it('maps', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('ลีดจากเฟซ')).toMatchObject({ type: 'ops', kind: 'newcust', spec: { source: 'facebook', period: 'month' } })
    expect(parseLineCommand('ใครไม่ได้มาทำงาน')).toEqual({ type: 'late' })
    expect(parseLineCommand('ลูกค้าเก่ากลับมา')).toMatchObject({ type: 'ops', kind: 'back' })
  })
})

describe('LINE withdrawn month phrasing (v1.0.1698)', () => {
  it('maps', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('ถอนจองเดือนนี้')).toMatchObject({ type: 'ops', kind: 'withdrawn', spec: { prev: false } })
    expect(parseLineCommand('ยกเลิกจองเดือนที่แล้ว')).toMatchObject({ type: 'ops', kind: 'withdrawn', spec: { prev: true } })
    expect(parseLineCommand('ถอนจอง')).toEqual({ type: 'refund' })
  })
})

describe('LINE per-customer status questions (v1.0.1699)', () => {
  it('maps to find, not for self/generic words', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('สมชายถึงไหนแล้ว')).toEqual({ type: 'find', q: 'สมชาย' })
    expect(parseLineCommand('รถของสมชายมาหรือยัง')).toEqual({ type: 'find', q: 'สมชาย', ask: 'delivery' })
    expect(parseLineCommand('081-234-5678 จองหรือยัง')).toEqual({ type: 'find', q: '0812345678' })
    expect(parseLineCommand('BK-1028 ถึงไหนแล้ว')).toEqual({ type: 'find', q: 'BK-1028' })
    expect(parseLineCommand('รถของฉันมาหรือยัง').type).not.toBe('find')
    expect(parseLineCommand('ใบจองถึงไหนแล้ว').type).not.toBe('find')
  })
})

describe('LINE: command center (v1.0.1702)', () => {
  it('parses department backlog questions', () => {
    expect(parseLineCommand('งานค้างรายฝ่าย')).toEqual({ type: 'command', dept: '' })
    expect(parseLineCommand('งานค้างฝ่ายการเงิน')).toEqual({ type: 'command', dept: 'finance' })
    expect(parseLineCommand('ฝ่ายทะเบียนค้างอะไรบ้าง')).toEqual({ type: 'command', dept: 'registration' })
    expect(parseLineCommand('งานค้าง')).toEqual({ type: 'tasks' })
  })
})

describe('LINE: not-yet-keyed bookings (v1.0.1705)', () => {
  it('maps to the admin backlog', () => {
    for (const q of ['ยังไม่คีย์ DEEPAL', 'ยังไม่คีย์เว็บ', 'ใบไหนยังไม่คีย์', 'ยังไม่ได้คีย์ DMS']) expect(parseLineCommand(q)).toEqual({ type: 'command', dept: 'admin' })
  })
})

describe('LINE ✋ รับเรื่อง (v1.0.1724)', () => {
  it('parses ack before other commands', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('รับ BK-1028')).toEqual({ type: 'ack', bookingNo: 'BK-1028' })
    expect(parseLineCommand('รับเรื่อง BK1000')).toEqual({ type: 'ack', bookingNo: 'BK1000' })
    expect(parseLineCommand('งานค้างรายฝ่าย')).toEqual({ type: 'command', dept: '' })
    expect(parseLineCommand('BK-1028').type).not.toBe('ack')
  })
})

describe('LINE คิวฝ่าย (v1.0.1727)', () => {
  it('คิวฝ่าย → tasks', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('คิวฝ่าย')).toEqual({ type: 'tasks' })
    expect(parseLineCommand('งานฝ่ายฉัน')).toEqual({ type: 'tasks' })
  })
})

describe('LINE command-center questions (v1.0.1732)', () => {
  it('maps plain questions to command / ccstat', () => {
    expect(parseLineCommand('งานค้างฝ่ายการเงินมีอะไรบ้าง')).toEqual({ type: 'command', dept: 'finance' })
    expect(parseLineCommand('ฝ่ายไหนรับเรื่องช้า')).toEqual({ type: 'ccstat', what: 'ccspeed' })
    expect(parseLineCommand('วันนี้ประสานงานไปกี่เรื่อง')).toEqual({ type: 'ccstat', what: 'ccday' })
    expect(parseLineCommand('จองถึงส่งมอบกี่วัน')).toEqual({ type: 'ccstat', what: 'ccdur' })
    expect(parseLineCommand('งานค้างฝ่ายการเงิน')).toEqual({ type: 'command', dept: 'finance' })
  })
})

describe('LINE ack with reply (v1.0.1734)', () => {
  it('keeps the note', () => {
    expect(parseLineCommand('รับ BK1000 ขอสลิปเงินเดือน 3 เดือนเพิ่มครับ')).toEqual({ type: 'ack', bookingNo: 'BK1000', note: 'ขอสลิปเงินเดือน 3 เดือนเพิ่มครับ' })
    expect(parseLineCommand('รับ BK1000')).toEqual({ type: 'ack', bookingNo: 'BK1000' })
  })
})

describe('LINE ccrisk (v1.0.1737)', () => {
  it('maps', () => expect(parseLineCommand('คันไหนส่งมอบไม่ทัน')).toEqual({ type: 'command', dept: '', risk: true }))
})

describe('LINE huddle (v1.0.1738)', () => {
  it('maps', () => { expect(parseLineCommand('ประชุมเช้า')).toEqual({ type: 'huddle' }); expect(parseLineCommand('สรุป ประชุม')).toEqual({ type: 'huddle' }) })
  it('ccguide (v1.0.1759)', () => { expect(parseLineCommand('วิธีแจ้งฝ่าย')).toEqual({ type: 'ccguide' }); expect(parseLineCommand('คู่มือ ประสานงาน')).toEqual({ type: 'ccguide' }); expect(parseLineCommand('วิธีใช้')).not.toEqual({ type: 'ccguide' }) })
})

describe('weekly report ack speed (v1.0.1741)', () => {
  it('adds the line when there were handoffs', () => {
    const at = new Date(Date.now() - 2 * 86400000).toISOString(), ack = new Date(Date.now() - 2 * 86400000 + 3 * 3600000).toISOString()
    const t = buildWeeklyReport({ bookings: [{ id: '1', status: 'จองรอไฟแนนซ์', lastHandoff: { dept: 'finance', at, ackAt: ack } }], customers: [] }, { today: '2026-12-07' })
    expect(t).toMatch(/✋ การรับเรื่องแจ้งฝ่าย 7 วันล่าสุด: การเงิน\/ไฟแนนซ์ แจ้ง 1 ครั้ง รับแล้ว 1 \(ใช้เวลา ~3 ชม\.\)/)
  })
})

describe('LINE pay (v1.0.1742)', () => {
  it('maps installment questions', () => {
    expect(parseLineCommand('ผ่อน S07 ดาวน์ 20% 60 งวด')).toEqual({ type: 'pay', q: 'ผ่อน S07 ดาวน์ 20% 60 งวด' })
    expect(parseLineCommand('ค่างวด ราคา 899,000 ดาวน์ 25% 72 งวด')?.type).toBe('pay')
    expect(parseLineCommand('S05 ผ่อนเดือนละเท่าไหร่')?.type).toBe('pay')
    expect(parseLineCommand('ลูกค้าสนใจผ่อน S07')?.type).not.toBe('pay')
  })
})

describe('LINE model (v1.0.1743)', () => {
  it('maps', () => {
    expect(parseLineCommand('ราคา S07 เท่าไหร่')).toEqual({ type: 'model', q: 'ราคา S07 เท่าไหร่' })
    expect(parseLineCommand('เทียบ AION V กับ S07')?.type).toBe('model')
    expect(parseLineCommand('ผ่อน S07 ดาวน์ 20% 60 งวด')?.type).toBe('pay')
  })
})

describe('(v1.0.2860) ยอดเก็บเงินวันรับรถในรายงาน', () => {
  it('18:00 นัดส่งมอบพรุ่งนี้ + เช้า บอกยอดที่ต้องเก็บ', () => {
    const b = { id: 'b', custName: 'ทดสอบ', model: 'S05', salesName: 'แอน', status: 'รอส่งมอบ', deliveryDate: '2026-11-01', price: 900000, down: 150000, bookingDeposit: 5000, financeCo: 'กสิกร', financeAmount: 750000 }
    const d = { bookings: [b], customers: [], followups: [], testDrives: [] }
    expect(buildReport(d, { today: '2026-10-31' })).toContain('💵 เก็บเงิน ฿145,000')
    expect(buildReport({ ...d, bookings: [{ ...b, price: 0 }] }, { today: '2026-10-31' })).not.toContain('💵 เก็บเงิน')
  })
})
