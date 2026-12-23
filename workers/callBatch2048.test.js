import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateKeyPairSync, createHmac } from 'node:crypto'
import worker, { parseLineCommand, parseCallBatch } from './daily-report.js'

describe('parseCallBatch (v1.0.2048)', () => {
  it('parses several call lines', () => {
    const c = parseLineCommand('โทรแล้ว วิภา สนใจ S07 นัดพรุ่งนี้\nมานีไม่รับสาย\n- สมชายสนใจ S05')
    expect(c.type).toBe('callbatch')
    expect(c.items.map(i => i.type)).toEqual(['touch', 'noanswer', 'interest'])
    expect(c.items[0]).toMatchObject({ q: 'วิภา', model: 'S07', when: 'พรุ่งนี้' })
  })
  it('rejects mixed or single', () => {
    expect(parseCallBatch('โทรแล้ว วิภา')).toBe(null)
    expect(parseCallBatch('โทรแล้ว วิภา\nงาน')).toBe(null)
    expect(parseLineCommand('ลีดใหม่ วิภา 0811111111\nสนใจ S07').type).not.toBe('callbatch')
  })
})

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const SECRET = 'test-secret'
const env = {
  FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_SECRET: SECRET, LINE_CHANNEL_ACCESS_TOKEN: 'lt', ALLOWED_ORIGIN: 'https://app.test', LINE_TARGET_ID: 'OWNER',
  FIRESTORE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'sa@test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
}
const S = v => ({ stringValue: v })
const doc = (col, id, fields) => ({ document: { name: `projects/p/databases/(default)/documents/${col}/${id}`, fields } })
let calls, replies
function mock(data) {
  calls = []; replies = []
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const u = String(url), body = opt.body && typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
    calls.push({ url: u, method: opt.method, body })
    const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.includes('/line_sales_targets/SELLER')) return ok({ fields: { name: S('เอ') } })
    if (u.includes('oauth2.googleapis.com/token')) return ok({ access_token: 'tok', expires_in: 3600 })
    if (u.includes('api.line.me/v2/bot/message/reply')) { replies.push(body.messages.map(m => m.text).join('\n')); return ok({}) }
    if (u.includes('api.line.me')) return ok({ totalUsage: 0, value: 1000 })
    if (u.endsWith(':runQuery')) { const col = body.structuredQuery.from[0].collectionId; return ok((data[col] || []).map(([id, f]) => doc(col, id, f))) }
    if (opt.method === 'POST' || opt.method === 'PATCH' || u.endsWith(':commit')) return ok({})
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

describe('LINE callbatch (v1.0.2048)', () => {
  it('logs each line for own customers', async () => {
    mock({ customers: [
      ['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), assignedTo: S('เอ') }],
      ['c2', { firstName: S('มานี'), lastName: S('ใจดี'), assignedTo: S('เอ') }],
      ['c3', { firstName: S('ชูใจ'), lastName: S('ของบี'), assignedTo: S('บี') }],
    ] })
    const r = await say('โทรแล้ว วิภา รอโบนัส นัดพรุ่งนี้\nมานีไม่รับสาย\nโทรแล้ว ชูใจ', 'SELLER')
    expect(r).toContain('🗂 บันทึก 2/3 รายการ')
    expect(r).toContain('✅ บันทึกผลโทร วิภา ทดสอบ')
    expect(r).toContain('📵 บันทึกว่าโทรหา มานี ใจดี ไม่ติด')
    expect(r).toContain('❓ "โทรแล้ว ชูใจ"')
    const logs = calls.filter(c => c.method === 'POST' && c.url.endsWith('/comm_logs'))
    expect(logs.length).toBe(2)
    expect(r).not.toContain('💡')
  })
})

describe('phrasing v1.0.2049', () => {
  it('no-answer variants, name-first นัด, เซ็นสัญญา arrival', () => {
    for (const t of ['วิภาปิดเครื่อง', 'โทรหาวิภาแล้วไม่รับ', 'วิภาสายไม่ว่าง']) expect(parseLineCommand(t)).toMatchObject({ type: 'noanswer', q: 'วิภา' })
    expect(parseLineCommand('แม่ไม่รับสาย').type).not.toBe('noanswer')
    expect(parseLineCommand('วิภาไม่รับรถ').type).not.toBe('noanswer')
    expect(parseLineCommand('วิภานัดทดลองขับพรุ่งนี้ 10 โมง')).toMatchObject({ type: 'tdbook', q: 'วิภา', time: '10:00' })
    expect(parseLineCommand('วิภานัดเซ็นสัญญาพรุ่งนี้บ่าย 2')).toMatchObject({ type: 'tdbook', kind: 'show', time: '14:00' })
    expect(parseLineCommand('ใครนัดทดลองขับพรุ่งนี้').type).toBe('testdrive')
    expect(parseLineCommand('วิภามาเซ็นสัญญาแล้ว')).toMatchObject({ type: 'apptarrive', q: 'วิภา' })
  })
})

describe('phrasing v1.0.2050', () => {
  it('customer questions → find card', () => {
    for (const t of ['วิภาสนใจรุ่นอะไร', 'วิภานัดวันไหน', 'นัดวิภาวันไหน', 'วิภามีนัดไหม', 'วิภาใครดูแล', 'วิภาเป็นลูกค้าใคร', 'วิภาโทรล่าสุดเมื่อไหร่']) expect(parseLineCommand(t)).toMatchObject({ type: 'find', q: 'วิภา' })
    for (const t of ['ลูกค้าสนใจรุ่นอะไร', 'นัดวันไหน', 'ส่งมอบวันไหน', 'มีนัดไหม']) expect(parseLineCommand(t).type).not.toBe('find')
  })
  it('walk-in lead + ลบนัด', () => {
    expect(parseLineCommand('walk in วิภา 0812345678 สนใจ S07').type).toBe('addlead')
    expect(parseLineCommand('ลูกค้าโทรเข้า สมชาย 0899999999 ถามราคา S05').type).toBe('addlead')
    expect(parseLineCommand('walk in วันนี้').type).not.toBe('addlead')
    expect(parseLineCommand('ลบนัดวิภา')).toMatchObject({ type: 'apptchange', act: 'cancel', q: 'วิภา' })
  })
})

describe('reassign v1.0.2051', () => {
  it('parses', () => {
    for (const t of ['โอนวิภาให้บี', 'ย้ายลูกค้าวิภาไปให้บี', 'เปลี่ยนเซลส์วิภาเป็นบี', 'ให้บีดูแลวิภา']) expect(parseLineCommand(t)).toEqual({ type: 'reassign', q: 'วิภา', to: 'บี' })
    expect(parseLineCommand('โอนเงินให้บี').type).not.toBe('reassign')
    expect(parseLineCommand('โอนลีดทั้งหมดให้บี').type).not.toBe('reassign')
    expect(parseLineCommand('ใครดูแลวิภา')).toMatchObject({ type: 'find', q: 'วิภา' })
  })
  it('owner moves customer + pending follow-ups', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), assignedTo: S('เอ') }], ['c2', { firstName: S('มานี'), assignedTo: S('บี') }]],
      followups: [['f1', { customerId: S('c1'), status: S('pending') }], ['f2', { customerId: S('c2'), status: S('pending') }]] })
    const r = await say('โอนวิภาให้บี')
    expect(r).toContain('👤 ย้าย วิภา ทดสอบ จาก เอ ให้ บี แล้วครับ')
    expect(r).toContain('นัดติดตามที่ค้าง 1 รายการ')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/customers/c1'))
    expect(p.body.fields.assignedTo.stringValue).toBe('บี')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/followups/f1'))).toBe(true)
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/followups/f2'))).toBe(false)
  })
  it('unknown seller / not owner', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), assignedTo: S('เอ') }]] })
    expect(await say('โอนวิภาให้ซี')).toContain('ไม่รู้จักเซลส์ "ซี"')
    mock({ customers: [['c1', { firstName: S('วิภา'), assignedTo: S('เอ') }]] })
    expect(await say('โอนวิภาให้บี', 'SELLER')).toContain('เฉพาะเจ้าของ')
    expect(calls.some(c => c.method === 'PATCH')).toBe(false)
  })
})

describe('price question with customer name (v1.0.2052)', () => {
  it('adds quote tip', async () => {
    mock({})
    const r = await say('วิภาขอราคา S07', 'SELLER')
    expect(r).toMatch(/📄 ออกใบเสนอให้เลย: ออกใบเสนอ วิภา \S+/)
    mock({})
    expect(await say('ราคา S07', 'SELLER')).not.toContain('ออกใบเสนอให้เลย')
  })
})

describe('phrasing v1.0.2053', () => {
  it('maps', () => {
    expect(parseLineCommand('ผลงานสัปดาห์นี้ของฉัน')).toEqual({ type: 'mydone', week: true })
    expect(parseLineCommand('วันนี้ได้กี่คัน')).toMatchObject({ type: 'ops', kind: 'bookday' })
    expect(parseLineCommand('ลูกค้า hot ที่ยังไม่จอง')).toMatchObject({ type: 'ops', kind: 'hotlist' })
  })
})

describe('TD result without appointment (v1.0.2054)', () => {
  it('parses spoken result', () => {
    expect(parseLineCommand('วิภาทดลองขับแล้ว ชอบมาก')).toMatchObject({ type: 'tdresult', q: 'วิภา', result: 'interested', note: 'ชอบมาก' })
    expect(parseLineCommand('วิภาลองขับแล้ว ไม่ชอบช่วงล่าง')).toMatchObject({ type: 'tdresult', result: 'notinterested' })
    expect(parseLineCommand('ใครทดลองขับแล้วชอบบ้าง').type).not.toBe('tdresult')
  })
  it('creates a done test drive for own customer', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), assignedTo: S('เอ'), interestedModel: S('S07') }]] })
    const r = await say('วิภาทดลองขับแล้ว ชอบมาก', 'SELLER')
    const post = calls.find(c => c.method === 'POST' && c.url.endsWith('/test_drives'))
    expect(post.body.fields.status.stringValue).toBe('done')
    expect(post.body.fields.result.stringValue).toBe('interested')
    expect(post.body.fields.customerId.stringValue).toBe('c1')
    expect(r).toContain('✅ ลงทดลองขับวันนี้ + ผลแล้ว: 🚙 วิภา ทดสอบ (S07)')
    expect(r).toContain('📞 นัดโทรตามพรุ่งนี้')
    expect(r).toContain('ออกใบเสนอ วิภา S07')
  })
})

describe('quote phrasing v1.0.2056', () => {
  it('maps', () => {
    expect(parseLineCommand('วิภาได้ใบเสนอแล้ว')).toMatchObject({ type: 'quoteresult', act: 'sent', q: 'วิภา' })
    expect(parseLineCommand('วิภาโอเคราคา')).toMatchObject({ type: 'quoteresult', act: 'accept', q: 'วิภา' })
    expect(parseLineCommand('วิภาตอบใบเสนอแล้ว ตกลง')).toMatchObject({ type: 'quoteresult', act: 'accept' })
    expect(parseLineCommand('วิภาไม่โอเคราคา').act).not.toBe('accept')
    expect(parseLineCommand('ต่ออายุใบเสนอวิภา')).toMatchObject({ type: 'quoteresult', act: 'extend', q: 'วิภา' })
    expect(parseLineCommand('ออกใบเสนอใหม่ วิภา S05')).toMatchObject({ type: 'quotecreate', words: 'วิภา S05' })
    expect(parseLineCommand('วิภาเปลี่ยนรุ่นเป็น S05')).toEqual({ type: 'carchange', q: 'วิภา', model: 'S05' }) // (v1.0.2943) มีใบจอง = แก้ใบจอง
    expect(parseLineCommand('ใครได้ใบเสนอแล้วบ้าง').type).toBe('quote')
  })
  it('ยังไม่มีใบจอง: เปลี่ยนรุ่น/สี = รุ่น/สีที่สนใจตามเดิม (v1.0.2943)', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), assignedTo: S('เอ') }]] })
    const a = await say('วิภาเปลี่ยนรุ่นเป็น S05', 'SELLER'), b = await say('วิภาขอเปลี่ยนสีเป็นดำ', 'SELLER')
    expect(a).toContain('S05'); expect(a).not.toContain('ใบจอง')
    expect(b).toContain('ดำ'); expect(b).not.toContain('แก้ใบจอง')
  })
  it('price objection note suggests discount request', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), assignedTo: S('เอ') }]] })
    const r = await say('วิภาว่าแพงไป รอคุยแฟน', 'SELLER')
    expect(r).toContain('📝 จดไว้ที่ วิภา ทดสอบ')
    expect(r).toContain('💰 ขออนุมัติส่วนลดให้: วิภาขอส่วนลด')
  })
  it('finance result note reminds to update the Sheet (v1.0.2073)', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), assignedTo: S('เอ') }]] })
    const r = await say('วิภาผ่านไฟแนนซ์แล้ว', 'SELLER')
    expect(r).toContain('📝 จดไว้ที่ วิภา ทดสอบ')
    expect(r).toContain('Google Sheet')
  })
})

describe('owner asks seller day (v1.0.2058)', () => {
  it('shows that seller summary', async () => {
    const now = new Date().toISOString()
    mock({ customers: [['c1', { firstName: S('วิภา'), assignedTo: S('บี') }]], comm_logs: [['l1', { type: S('call'), createdBy: S('บี'), createdAt: { timestampValue: now }, customerId: S('c1'), note: S('คุยแล้ว') }]] })
    const r = await say('บีวันนี้ทำอะไรไปบ้าง')
    expect(r).toContain('📊 สรุปวันนี้ของ บี')
    expect(r).toContain('📞 โทร 1 สาย')
  })
  it('seller cannot see others', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), assignedTo: S('บี') }], ['c2', { firstName: S('มานี'), assignedTo: S('เอ') }]] })
    expect(await say('สรุปวันนี้ของบี', 'SELLER')).toContain('🔒')
  })
})

describe('follow-up done phrasing (v1.0.2059)', () => {
  it('maps to touch', () => {
    for (const t of ['ตามวิภาแล้ว', 'ติดตามวิภาแล้ว', 'วิภาตามแล้ว', 'ปิดนัดวิภา', 'นัดวิภาเสร็จแล้ว', 'done วิภา']) expect(parseLineCommand(t)).toMatchObject({ type: 'touch', q: 'วิภา' })
    for (const t of ['ตามงานแล้ว', 'ปิดนัดทั้งหมด', 'ตามเรื่องไฟแนนซ์แล้ว', 'นัดพรุ่งนี้เสร็จแล้ว']) expect(parseLineCommand(t).type).not.toBe('touch')
    expect(parseLineCommand('ตามเรื่องไฟแนนซ์แล้ว').type).not.toBe('find')
  })
})

describe('call result books test drive (v1.0.2061)', () => {
  it('one message: log + TD', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0811111111'), assignedTo: S('เอ'), interestedModel: S('S07') }]] })
    const r = await say('โทรแล้ว วิภา สนใจ S07 ทดลองขับพรุ่งนี้ 10 โมง', 'SELLER')
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/comm_logs'))).toBe(true)
    const td = calls.find(c => c.method === 'POST' && c.url.endsWith('/test_drives'))
    expect(td.body.fields.time.stringValue).toBe('10:00')
    expect(r).toContain('✅ บันทึกผลโทร วิภา ทดสอบ')
    expect(r).toContain('🚙 นัดทดลองขับแล้ว: วิภา ทดสอบ')
    expect(r).not.toContain('ยังไม่มีนัดครั้งถัดไป')
  })
  it('no date → no TD', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), phone: S('0811111111'), assignedTo: S('เอ') }]] })
    await say('โทรแล้ว วิภา อยากทดลองขับ', 'SELLER')
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/test_drives'))).toBe(false)
  })
})

describe('batch books TD (v1.0.2062)', () => {
  it('books from a batch line', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0811111111'), assignedTo: S('เอ') }], ['c2', { firstName: S('มานี'), phone: S('0822222222'), assignedTo: S('เอ') }]] })
    const r = await say('โทรแล้ว วิภา ทดลองขับพรุ่งนี้ 10 โมง\nมานีไม่รับสาย', 'SELLER')
    expect(r).toContain('🚙 นัดทดลองขับแล้ว: วิภา ทดสอบ')
    expect(r).toContain('🗂 บันทึก 2/2')
  })
})

describe('set phone + temp phrasing (v1.0.2063)', () => {
  it('updates phone, refuses duplicate', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000000'), assignedTo: S('เอ') }], ['c2', { firstName: S('มานี'), phone: S('0822222222'), assignedTo: S('บี') }]] })
    const r = await say('วิภาเปลี่ยนเบอร์เป็น 081-234-5678', 'SELLER')
    expect(r).toContain('📞 บันทึกเบอร์ วิภา ทดสอบ เป็น 0812345678 แล้วครับ (เดิม 0800000000)')
    expect(calls.find(c => c.method === 'PATCH' && c.url.includes('/customers/c1')).body.fields.phone.stringValue).toBe('0812345678')
    mock({ customers: [['c1', { firstName: S('วิภา'), phone: S('0800000000'), assignedTo: S('เอ') }], ['c2', { firstName: S('มานี'), phone: S('0822222222'), assignedTo: S('บี') }]] })
    expect(await say('เพิ่มเบอร์วิภา 0822222222', 'SELLER')).toContain('เป็นของ มานี')
    expect(calls.some(c => c.method === 'PATCH')).toBe(false)
  })
  it('temp phrasing', () => {
    expect(parseLineCommand('วิภาสนใจมาก')).toEqual({ type: 'temp', temp: 'hot', q: 'วิภา' })
    expect(parseLineCommand('วิภาไม่ค่อยสนใจ')).toEqual({ type: 'temp', temp: 'cold', q: 'วิภา' })
    expect(parseLineCommand('อากาศร้อนมาก').type).not.toBe('temp')
  })
})

describe('english shorthand (v1.0.2066)', () => {
  it('maps', () => {
    expect(parseLineCommand('fu วิภา พรุ่งนี้')).toMatchObject({ type: 'plan', q: 'วิภา' })
    expect(parseLineCommand('TD วิภา พรุ่งนี้ 10:00')).toMatchObject({ type: 'tdbook', time: '10:00' })
    expect(parseLineCommand('QT วิภา S07')).toMatchObject({ type: 'quotecreate' })
    expect(parseLineCommand('วิภา NA')).toMatchObject({ type: 'noanswer', q: 'วิภา' })
    expect(parseLineCommand('called วิภา สนใจ S07')).toMatchObject({ type: 'touch', model: 'S07' })
    expect(parseLineCommand('td')).toMatchObject({ type: 'testdrive' })
    expect(parseLineCommand('call me').type).toBe('none')
  })
})

describe('trailing emoji/punctuation (v1.0.2068)', () => {
  it('ignored', () => {
    expect(parseLineCommand('วิภาไม่รับสาย!!')).toMatchObject({ type: 'noanswer', q: 'วิภา' })
    expect(parseLineCommand('นัดวิภาพรุ่งนี้ค่ะ 🙏')).toMatchObject({ type: 'plan', q: 'วิภา' })
    expect(parseLineCommand('งาน 🙏').type).toBe('tasks')
    expect(parseLineCommand('โทรแล้ว วิภา.')).toMatchObject({ type: 'touch', q: 'วิภา' })
    expect(parseLineCommand('วิภาไม่รับสาย?').type).toBe('none')
  })
})
