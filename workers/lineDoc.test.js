// (v1.0.2507) ส่งรูป/ไฟล์ให้บอท LINE อ่าน — ฟังก์ชันล้วน + webhook ครบวงจร (fetch จำลอง)
import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateKeyPairSync, createHmac } from 'node:crypto'
import ExcelJS from 'exceljs'
import worker, { lineMessages } from './daily-report.js'
import { parseLastDocCmd, lineLastDoc, announceDraft, lineDocInfo, parseDocCmd, lineDocProblem, docReadReply, matchDocCustomer, docInput, newDocCode, geminiDocBody, parseBindCmd, bindActive, bindResult, parsePasteDoc, isRecentDocsQuestion, recentDocsText, stalePendingIds, isRivalListQuestion } from './lineDoc.js'

describe('lineDoc pure helpers', () => {
  it('lineDocInfo: image / pdf / xlsx / sticker', () => {
    expect(lineDocInfo({ type: 'image', id: '1' }).kind).toBe('image')
    expect(lineDocInfo({ type: 'image', contentProvider: { type: 'external' } })).toBeNull()
    expect(lineDocInfo({ type: 'file', fileName: 'โปร ธ.ค..pdf', fileSize: 1000 })).toMatchObject({ kind: 'pdf', mime: 'application/pdf' })
    expect(lineDocInfo({ type: 'file', fileName: 'rate.xlsx' }).kind).toBe('excel')
    expect(lineDocInfo({ type: 'sticker' })).toBeNull()
    expect(lineDocInfo({ type: 'text', text: 'x' })).toBeNull()
  })
  it('parseDocCmd', () => {
    expect(parseDocCmd('บันทึกเอกสาร ab3cd')).toEqual({ act: 'save', code: 'ab3cd', pick: 0 })
    expect(parseDocCmd('✅ บันทึกเอกสาร AB3CD 2')).toEqual({ act: 'save', code: 'ab3cd', pick: 2 })
    expect(parseDocCmd('ปิดโปรเดิม ab3cd')).toEqual({ act: 'close', code: 'ab3cd' })
    expect(parseDocCmd('บันทึก สมชาย โทรแล้ว')).toBeNull()
    expect(parseDocCmd('บันทึกเอกสาร')).toBeNull()
  })
  it('newDocCode is 5 safe chars', () => {
    const c = newDocCode()
    expect(c).toMatch(/^[a-z2-9]{5}$/)
    expect(parseDocCmd(`บันทึกเอกสาร ${c}`).code).toBe(c)
  })
  it('lineDocProblem: old formats / too big', () => {
    expect(lineDocProblem({ kind: 'xls' })).toBe('') // (v1.0.2626) อ่านได้แล้ว
    expect(lineDocProblem({ kind: 'unknown' })).toContain('.xlsx')
    expect(lineDocProblem({ kind: 'pdf', size: 9 * 1048576 })).toContain('ใหญ่เกิน')
    expect(lineDocProblem({ kind: 'pdf', size: 1000 })).toBe('')
  })
  it('docReadReply: campaign → save button', () => {
    const r = docReadReply({ category: 'campaign', title: 'โปร ธ.ค.', summary: 'ลด 30,000', keyPoints: ['ลด 30,000'], brand: 'DEEPAL', models: 'S07', validFrom: '2026-12-01', validTo: '2026-12-31', programs: [{ type: 'brand', title: 'ลดเงินสด', amount: 30000 }], customer: null, memory: 'x' }, { code: 'ab3cd' })
    expect(r.text).toContain('📥 อ่านแล้ว')
    expect(r.text).toContain('🎁 พบแคมเปญ 1 รายการ')
    expect(r.text).toContain('01/12/2569')
    expect(r.quick[0]).toEqual({ label: '✅ บันทึก', text: 'บันทึกเอกสาร ab3cd' })
  })
  it('docReadReply: customer doc not sure → pick buttons, no save button', () => {
    const res = { category: 'customer_doc', title: 'บัตร', summary: '', keyPoints: [], programs: [], customer: { name: 'สมชาย ใจดี', docTypes: ['บัตรประชาชน'] } }
    const r = docReadReply(res, { code: 'ab3cd', match: { best: { id: 'a', firstName: 'สมชาย' }, candidates: [{ id: 'a', firstName: 'สมชาย', lastName: 'ใจงาม' }, { id: 'b', firstName: 'สมชาย', lastName: 'ดีมาก' }], sure: false } })
    expect(r.quick.filter(q => !q.text.startsWith('ถามเอกสาร')).map(q => q.text)).toEqual(['บันทึกเอกสาร ab3cd 1', 'บันทึกเอกสาร ab3cd 2'])
    expect(r.quick.every(q => q.label.length <= 20)).toBe(true)
    const none = docReadReply(res, { code: 'ab3cd', match: { best: null, candidates: [], sure: false } })
    expect(none.text).toContain('ลีดใหม่ สมชาย ใจดี')
    const withPhone = docReadReply({ ...res, customer: { ...res.customer, phone: '0812345678' } }, { code: 'ab3cd', match: { best: null, candidates: [], sure: false } })
    // (v1.0.2905) ชื่อ+เบอร์ครบ → ✅ บันทึก ครั้งเดียว เพิ่มลูกค้าใหม่ให้ด้วย
    expect(withPhone.quick[0]).toEqual({ label: '✅ บันทึก', text: 'บันทึกเอกสาร ab3cd' })
    expect(withPhone.text).toContain('เพิ่มเป็นลูกค้าใหม่')
    expect(withPhone.quick.some(q => q.label === '➕ เพิ่มเป็นลีดใหม่')).toBe(false)
  })
  it('matchDocCustomer: seller own customers first, others only when sure', () => {
    const cs = [{ id: '1', firstName: 'สมชาย', lastName: 'ใจดี', phone: '0811111111', assignedTo: 'บี' }, { id: '2', firstName: 'สมชาย', lastName: 'มีสุข', phone: '0822222222', assignedTo: 'ซี' }]
    expect(matchDocCustomer(cs, { name: 'สมชาย มีสุข' }, 'บี').best.id).toBe('2')
    expect(matchDocCustomer(cs, { name: 'สมชาย' }, 'บี').candidates.map(c => c.id)).toEqual(['1'])
    expect(matchDocCustomer(cs, { name: 'สมชาย' }, '').candidates.length).toBe(2)
  })
  it('docInput: xlsx → text, image → inline', async () => {
    const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('เรท')
    ws.addRow(['ไฟแนนซ์', 'ดาวน์', 'ดอกเบี้ย']); ws.addRow(['SCB', 25, 1.99])
    const x = await docInput({ kind: 'excel' }, new Uint8Array(await wb.xlsx.writeBuffer()))
    expect(x.text).toContain('SCB | 25 | 1.99')
    const im = await docInput({ kind: 'image', mime: 'image/jpeg' }, new Uint8Array([1, 2, 3]))
    expect(im.inline).toEqual({ mimeType: 'image/jpeg', data: 'AQID' })
    expect(geminiDocBody('P', im).contents[0].parts[0].inlineData.data).toBe('AQID')
    await expect(docInput({ kind: 'text' }, new Uint8Array([]))).rejects.toThrow('ไม่มีข้อความ')
  })
  it('parseBindCmd', () => {
    expect(parseBindCmd('ส่งเอกสาร วิภา')).toEqual({ q: 'วิภา' })
    expect(parseBindCmd('เอกสารของคุณวิภา สุขใจ')).toEqual({ q: 'วิภา สุขใจ' })
    expect(parseBindCmd('ส่งเอกสาร 0899998888')).toEqual({ q: '0899998888' })
    expect(parseBindCmd('เลิกผูกเอกสาร')).toEqual({ off: true })
    expect(parseBindCmd('ส่งเอกสารไฟแนนซ์แล้ว')).toBeNull()
    expect(parseBindCmd('วิภาส่งเอกสารแล้ว')).toBeNull()
    expect(parseBindCmd('เอกสารไฟแนนซ์ วิภา')).toBeNull()
  })
  it('bindActive / bindResult', () => {
    expect(bindActive({ customerId: 'C1', until: '2026-12-20T10:15:00Z' }, '2026-12-20T10:00:00Z')).toBe(true)
    expect(bindActive({ customerId: 'C1', until: '2026-12-20T09:00:00Z' }, '2026-12-20T10:00:00Z')).toBe(false)
    expect(bindActive({ customerId: '', until: '' }, '2026-12-20T10:00:00Z')).toBe(false)
    const r = bindResult({ category: 'receipt', title: 'Statement', summary: 'บัญชี 123-4-56789-0', keyPoints: [], programs: [], customer: null }, { id: 'C1', name: 'วิภา สุขใจ' })
    expect(r.category).toBe('customer_doc')
    expect(r.customer.name).toBe('วิภา สุขใจ')
    expect(r.summary).not.toContain('56789')
    expect(bindResult({ category: 'campaign', programs: [1] }, { id: 'C1', name: 'x' }).category).toBe('campaign')
  })
  it('parsePasteDoc needs a long text after อ่าน', () => {
    const long = 'แคมเปญ DEEPAL S07 เดือนธันวาคม ลดเงินสด 30,000 บาท ดอกเบี้ย 0% 48 งวด ถึง 31/12/2569'
    expect(parsePasteDoc(`อ่านประกาศนี้\n${long}`)).toBe(long)
    expect(parsePasteDoc(`อ่าน: ${long}`)).toBe(long)
    expect(parsePasteDoc('อ่านแล้ว')).toBe('')
    expect(parsePasteDoc(long)).toBe('')
  })
  it('isRecentDocsQuestion / recentDocsText', () => {
    expect(isRecentDocsQuestion('เอกสารล่าสุด')).toBe(true)
    expect(isRecentDocsQuestion('เอกสารที่ส่งมา มีอะไรบ้าง')).toBe(true)
    expect(isRecentDocsQuestion('เอกสารไฟแนนซ์ วิภา')).toBe(false)
    const docs = [
      { id: '1', title: 'โปร ธ.ค.', category: 'campaign', status: 'saved', savedTo: { programIds: ['a'] }, lineUserId: 'U_B', createdAt: '2026-12-20T03:00:00Z' },
      { id: '2', title: 'เรท SCB', category: 'finance_rate', status: 'read', code: 'ab3cd', pending: {}, lineUserId: 'U_B', createdAt: '2026-12-20T04:00:00Z' },
      { id: '3', title: 'ของคนอื่น', category: 'knowledge', status: 'read', lineUserId: 'U_C', createdAt: '2026-12-20T05:00:00Z' },
    ]
    const r = recentDocsText(docs, { userId: 'U_B', name: 'บี' })
    expect(r.text).toContain('2 รายการ')
    expect(r.text.indexOf('เรท SCB')).toBeLessThan(r.text.indexOf('โปร ธ.ค.'))
    expect(r.text).not.toContain('ของคนอื่น')
    expect(r.quick).toEqual([{ label: '✅ เรท SCB', text: 'บันทึกเอกสาร ab3cd' }])
    expect(recentDocsText(docs, { isOwner: true }).text).toContain('3 รายการ')
  })
  it('announceDraft: short team announcement for campaigns only', async () => {
    const { parseAnnounceCommand } = await import('../src/utils/commandCenter.js')
    const a = announceDraft({ category: 'campaign', title: 'โปร DEEPAL ธ.ค.', validTo: '2026-12-31', programs: [{ title: 'ลดเงินสด S07', amount: 30000 }], summary: 'x' })
    expect(a).toContain('ประกาศ ทีมขาย 🎁 โปรใหม่: โปร DEEPAL ธ.ค. ถึง 31/12/2569')
    expect(a).toContain('• ลดเงินสด S07 30,000 บาท')
    expect(parseAnnounceCommand(a).dept).not.toBe('all')
    const long = announceDraft({ category: 'finance_rate', title: 'ก'.repeat(200), summary: 'ข'.repeat(400), programs: [] })
    expect(long.length).toBeLessThanOrEqual(300)
    expect(parseAnnounceCommand(long)).toBeTruthy()
    expect(announceDraft({ category: 'customer_doc' })).toBe('')
  })
  it('lineMessages quickItems keep custom labels', () => {
    const m = lineMessages('hi', { quickItems: [{ label: '✅ บันทึก', text: 'บันทึกเอกสาร ab3cd' }] })
    expect(m[0].quickReply.items[0].action).toEqual({ type: 'message', label: '✅ บันทึก', text: 'บันทึกเอกสาร ab3cd' })
  })
})

// ── webhook ครบวงจร ──
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const SECRET = 'test-secret'
const env = {
  FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_SECRET: SECRET, LINE_CHANNEL_ACCESS_TOKEN: 'lt', ALLOWED_ORIGIN: 'https://app.test', LINE_TARGET_ID: 'OWNER', GEMINI_API_KEY: 'gk',
  FIRESTORE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'sa@test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
}
const S = v => ({ stringValue: v })
const doc = (col, id, fields) => ({ document: { name: `projects/p/databases/(default)/documents/${col}/${id}`, fields } })
let calls, replies, aiText
function mock(data, { sellers = {}, binds = {} } = {}) {
  calls = []; replies = []
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const u = String(url), body = opt.body && typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
    calls.push({ url: u, method: opt.method || 'GET', body })
    const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.includes('oauth2.googleapis.com/token')) return ok({ access_token: 'tok', expires_in: 3600 })
    if (u.includes('api.line.me/v2/bot/message/reply')) { replies.push(body); return globalThis.__replyExpired ? { ok: false, status: 400, json: async () => ({ message: 'Invalid reply token' }) } : ok({}) }
    if (u.includes('api.line.me/v2/bot/message/push')) { replies.push(body); return ok({}) }
    if (u.includes('api-data.line.me')) return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([255, 216, 255, 1, 2, 3]).buffer }
    if (u.includes('api.line.me')) return ok({})
    if (u.includes(':generateContent')) return ok({ candidates: [{ content: { parts: [{ text: aiText }] } }] })
    if (u.includes(':embedContent')) return ok({ embedding: { values: [0.1, 0.2, 0.3] } })
    if (u.includes('/line_sales_targets/')) { const id = decodeURIComponent(u.split('/').pop()); return sellers[id] ? ok({ fields: { name: S(sellers[id]) } }) : { ok: false, status: 404, json: async () => ({}) } }
    if (u.includes('/line_doc_binds/') && (opt.method || 'GET') === 'GET') { const id = decodeURIComponent(u.split('/').pop()); return binds[id] ? ok({ fields: Object.fromEntries(Object.entries(binds[id]).map(([k, v]) => [k, S(v)])) }) : { ok: false, status: 404, json: async () => ({}) } }
    if (u.includes('/customers/C1') && (opt.method || 'GET') === 'GET') return ok({ fields: { firstName: S('วิภา'), lastName: S('สุขใจ'), assignedTo: S('บี') } })
    if (u.endsWith(':runQuery')) { const col = body.structuredQuery.from[0].collectionId; return ok((data[col] || []).map(([id, f]) => doc(col, id, f))) }
    if (opt.method === 'POST' && /\/documents\/customers\?documentId=/.test(u)) return ok({ name: 'projects/p/databases/(default)/documents/customers/NEWC' })
    if (opt.method === 'POST' && /\/documents\/[a-z_]+$/.test(u)) { const col = u.split('/').pop(); return ok({ name: `projects/p/databases/(default)/documents/${col}/NEW_${col}` }) }
    if (opt.method === 'PATCH' && globalThis.__failPatch && u.includes(globalThis.__failPatch)) return { ok: false, status: 503, json: async () => ({}), text: async () => '' }
    if (opt.method === 'PATCH' || u.endsWith(':commit')) return ok({})
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
  }))
}
async function send(message, userId = 'OWNER') {
  const raw = JSON.stringify({ events: [{ type: 'message', replyToken: 'r', source: { type: 'user', userId }, message }] })
  const sig = createHmac('sha256', SECRET).update(raw).digest('base64')
  const res = await worker.fetch(new Request('https://w.test/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': sig, 'Content-Type': 'application/json' }, body: raw }), env)
  expect(res.status).toBe(200)
  const last = replies.at(-1)
  return { text: (last?.messages || []).map(m => m.text).join('\n'), quick: (last?.messages?.at(-1)?.quickReply?.items || []).map(i => i.action) }
}
const posted = col => calls.filter(c => c.method === 'POST' && c.url.endsWith(`/documents/${col}`))
afterEach(() => vi.unstubAllGlobals())

describe('LINE webhook: staff sends a document (v1.0.2507)', () => {
  const campaign = JSON.stringify({ category: 'campaign', title: 'โปร DEEPAL ธ.ค.', summary: 'ลดเงินสด 30,000 บาท', keyPoints: ['ลด 30,000'], brand: 'DEEPAL', models: 'S07', validFrom: '2026-12-01', validTo: '2026-12-31', programs: [{ type: 'brand', title: 'ลดเงินสด S07', amount: 30000, dateFrom: '2026-12-01', dateTo: '2026-12-31' }], memory: 'S07 ลด 30,000 ถึง 31/12/2569' })

  it('owner sends image → AI reads, ai_documents saved with code, reply has ✅ บันทึก', async () => {
    mock({}); aiText = campaign
    const r = await send({ type: 'image', id: 'm1' })
    expect(r.text).toContain('📥 อ่านแล้ว')
    expect(r.text).toContain('ลดเงินสด S07')
    const save = r.quick.find(q => q.label === '✅ บันทึก')
    expect(save.text).toMatch(/^บันทึกเอกสาร [a-z2-9]{5}$/)
    const ad = posted('ai_documents')[0].body.fields
    expect(ad.via.stringValue).toBe('line')
    expect(ad.status.stringValue).toBe('read')
    expect(ad.code.stringValue).toBe(save.text.split(' ')[1])
    expect(ad.hash.stringValue).toMatch(/^[0-9a-f]{64}$/)
    expect(ad.lineMsgIds.arrayValue.values.map(v => v.stringValue)).toEqual(['m1']) // (v1.0.2697) เก็บแค่รหัสข้อความ ไม่เก็บไฟล์
    // inline image went to Gemini
    const g = calls.find(c => c.url.includes(':generateContent'))
    expect(g.body.contents[0].parts[0].inlineData.mimeType).toBe('image/jpeg')
    expect(calls.some(c => c.url.includes('/chat/loading/start'))).toBe(true)
  })

  it('same file again after saving → ♻️ no AI call', async () => {
    mock({ ai_documents: [['D1', { hash: S('h'), status: S('saved'), title: S('โปร DEEPAL ธ.ค.'), byName: S('บี'), savedTo: { mapValue: { fields: { kbId: S('k1') } } } }]] }); aiText = campaign
    const r = await send({ type: 'image', id: 'm1' })
    expect(r.text).toContain('♻️ ไฟล์นี้เคยบันทึกแล้ว')
    expect(r.text).toContain('LAMI จำแล้ว')
    expect(calls.some(c => c.url.includes(':generateContent'))).toBe(false)
  })

  it('"บันทึกเอกสาร CODE" → sales_programs + kb_articles + rag_chunks, ai_documents saved, offers closing old round', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-28T05:00:00Z')) // โปรในเทสหมด 31/12/2569
    try {
    const pend = { mapValue: { fields: { programs: { arrayValue: { values: [{ mapValue: { fields: { type: S('brand'), title: S('ลดเงินสด S07'), brand: S('DEEPAL'), models: S('S07'), amount: { integerValue: '30000' }, dateFrom: S('2026-12-15'), dateTo: S('2026-12-31') } } }] } }, customer: { nullValue: null } } } }
    mock({
      ai_documents: [['D1', { code: S('ab3cd'), status: S('read'), category: S('campaign'), title: S('โปร DEEPAL ธ.ค.'), summary: S('ลดเงินสด 30,000'), brand: S('DEEPAL'), models: S('S07'), validFrom: S('2026-12-15'), validTo: S('2026-12-31'), memory: S('S07 ลด 30,000'), lineUserId: S('OWNER'), fileName: S('โปร.pdf'), pending: pend }]],
      customers: [['C9', { firstName: S('มานะ'), interestedModel: S('S07'), stage: S('lead'), assignedTo: S('บี') }]],
      sales_programs: [['NEW_sales_programs', { type: S('brand'), title: S('ลดเงินสด S07'), brand: S('DEEPAL'), models: { arrayValue: { values: [S('S07')] } }, dateFrom: S('2026-12-15'), dateTo: S('2026-12-31'), status: S('active') }], ['OLD', { type: S('brand'), title: S('ลดเงินสด S07 รอบแรก'), brand: S('DEEPAL'), models: { arrayValue: { values: [S('S07')] } }, dateFrom: S('2026-12-01'), dateTo: S('2026-12-31'), status: S('active') }]],
    })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร ab3cd' })
    expect(r.text).toContain('✅ บันทึกแล้ว')
    expect(r.text).toContain('🎁 เข้าศูนย์แคมเปญ 1 รายการ')
    expect(r.text).toContain('🎯 โปรนี้ช่วยปิดลูกค้าได้ 1 คน: มานะ (S07)')
    expect(r.text).toContain('🧠 LAMI จำไว้แล้ว')
    const sp = posted('sales_programs')[0].body.fields
    expect(sp.source.stringValue).toBe('ai-doc')
    expect(sp.status.stringValue).toBe('active')
    expect(posted('kb_articles')[0].body.fields.cat.stringValue).toBe('ai-doc')
    const rag = calls.find(c => c.method === 'PATCH' && c.url.includes('/rag_chunks/kb_articles_NEW_kb_articles'))
    expect(rag.body.fields.embedding.arrayValue.values.length).toBe(3)
    const upd = calls.find(c => c.method === 'PATCH' && c.url.includes('/ai_documents/D1'))
    expect(upd.body.fields.status.stringValue).toBe('saved')
    expect(r.text).toContain('🔁 มีแคมเปญเดิม 1 รายการ')
    expect(r.quick.find(q => q.label === '🔁 ปิดโปรเดิม').text).toBe('ปิดโปรเดิม ab3cd')
    expect(r.quick.find(q => q.label === '📢 ประกาศทีมขาย').text).toMatch(/^ประกาศ ทีมขาย 🎁/)
    } finally { vi.useRealTimers() }
  })

  it('"ปิดโปรเดิม CODE" → old program dateTo set', async () => {
    mock({ ai_documents: [['D1', { code: S('ab3cd'), status: S('saved'), lineUserId: S('OWNER'), closeList: { arrayValue: { values: [{ mapValue: { fields: { id: S('OLD'), end: S('2026-12-14'), oldTo: S('2026-12-31'), title: S('รอบแรก') } } }] } } }]] })
    const r = await send({ type: 'text', text: 'ปิดโปรเดิม ab3cd' })
    expect(r.text).toContain('✅ ปิดแคมเปญเดิม 1 รายการ')
    expect(r.text).toContain('14/12/2569')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/sales_programs/OLD'))
    expect(p.body.fields.dateTo.stringValue).toBe('2026-12-14')
  })

  it('seller customer doc: sure match → note in customer file + occupation filled', async () => {
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, customer: { mapValue: { fields: { name: S('วิภา สุขใจ'), phone: S('0899998888'), docTypes: { arrayValue: { values: [S('สลิปเงินเดือน')] } }, occupation: S('พนักงานบริษัท'), income: { integerValue: '35000' } } } } } } }
    mock({
      ai_documents: [['D2', { code: S('cust2'), status: S('read'), category: S('customer_doc'), title: S('สลิปเงินเดือน'), summary: S('เงินเดือน 35,000'), lineUserId: S('U_B'), fileName: S('slip.jpg'), pending: pend }]],
      customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), phone: S('089-999-8888'), assignedTo: S('บี') }]],
    }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร cust2' }, 'U_B')
    expect(r.text).toContain('🪪 บันทึกในแฟ้ม วิภา สุขใจ')
    const note = posted('customer_notes')[0].body.fields
    expect(note.customerId.stringValue).toBe('C1')
    expect(note.staff.stringValue).toBe('บี')
    const cp = calls.find(c => c.method === 'PATCH' && c.url.includes('/customers/C1'))
    expect(cp.body.fields.occupation.stringValue).toBeTruthy()
    expect(cp.body.fields.monthlyIncome.integerValue).toBe('35000')
    expect(posted('kb_articles').length).toBe(0)
  })

  it('owner saves a doc into บี\'s customer → push tells บี (v1.0.2638)', async () => {
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, customer: { mapValue: { fields: { name: S('วิภา สุขใจ'), phone: S('0899998888'), docTypes: { arrayValue: { values: [S('สลิปเงินเดือน')] } } } } } } } }
    mock({
      ai_documents: [['D3', { code: S('cust3'), status: S('read'), category: S('customer_doc'), title: S('สลิปเงินเดือน'), summary: S('เงินเดือน 35,000'), lineUserId: S('OWNER'), fileName: S('slip.jpg'), pending: pend }]],
      customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), phone: S('089-999-8888'), assignedTo: S('บี') }]],
      line_sales_targets: [['U_B', { name: S('บี'), userId: S('U_B') }]],
    })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร cust3' }, 'OWNER')
    expect(r.text).toContain('🔔 แจ้ง บี (ผู้ดูแลลูกค้า) แล้ว')
    const push = replies.find(x => x.to === 'U_B')
    expect(push.messages[0].text).toContain('📥 เจ้าของ บันทึกเอกสารลูกค้าของ วิภา สุขใจ')
  })

  it('own quote (made outside the app) → quotations record status sent (v1.0.2645)', async () => {
    const N = v => ({ integerValue: String(v) })
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, customer: { mapValue: { fields: { name: S('วิภา สุขใจ'), phone: S('0899998888'), docTypes: { arrayValue: { values: [S('ใบเสนอราคา')] } } } } }, quote: { mapValue: { fields: { brand: S('DEEPAL'), model: S('S07'), price: N(1199000), discount: N(50000), months: N(60), downPct: N(20), rate: { doubleValue: 2.49 } } } } } } }
    mock({
      ai_documents: [['D9', { code: S('cust9'), status: S('read'), category: S('own_quote'), title: S('ใบเสนอราคา'), summary: S('S07'), lineUserId: S('U_B'), fileName: S('q.jpg'), pending: pend }]],
      customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), phone: S('089-999-8888'), assignedTo: S('บี') }]],
    }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร cust9' }, 'U_B')
    expect(r.text).toContain('📄 เพิ่มในรายการใบเสนอราคาแล้ว')
    const q = posted('quotations')[0].body.fields
    expect(q.customerId.stringValue).toBe('C1')
    expect(q.status.stringValue).toBe('sent')
    expect(q.finalPrice.integerValue).toBe('1149000')
    expect(q.salesperson.stringValue).toBe('บี')
    expect(posted('kb_articles').length).toBe(0)
  })

  it('someone else\'s document cannot be saved by another seller', async () => {
    mock({ ai_documents: [['D2', { code: S('cust2'), status: S('read'), category: S('knowledge'), lineUserId: S('U_B') }]] }, { sellers: { U_C: 'ซี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร cust2' }, 'U_C')
    expect(r.text).toContain('🔒')
  })

  it('customer (not staff) sends image → not read by AI (kept as chat)', async () => {
    mock({}); aiText = campaign
    await send({ type: 'image', id: 'm9' }, 'U_CUSTOMER')
    expect(calls.some(c => c.url.includes(':generateContent'))).toBe(false)
    expect(calls.some(c => c.url.includes('api-data.line.me') && c.url.includes('m9'))).toBe(false)
  })

  it('unknown file type → tells how to fix, no download', async () => {
    mock({})
    const r = await send({ type: 'file', id: 'm3', fileName: 'rate.exe', fileSize: 2000 })
    expect(r.text).toContain('.xlsx')
    expect(calls.some(c => c.url.includes('api-data.line.me'))).toBe(false)
  })

  it('ส่งเอกสาร วิภา → bind 15 min', async () => {
    mock({ customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), phone: S('0899998888'), assignedTo: S('บี') }], ['C2', { firstName: S('วิภา'), lastName: S('อื่น'), assignedTo: S('ซี') }]],
      ai_documents: [['A1', { category: S('customer_doc'), title: S('บัตรประชาชน'), status: S('saved'), savedTo: { mapValue: { fields: { customerId: S('C1') } } }, createdAt: S('2026-12-19T03:00:00Z') }]] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'ส่งเอกสาร วิภา' }, 'U_B')
    expect(r.text).toContain('📎 พร้อมรับเอกสารของ วิภา สุขใจ')
    expect(r.text).toContain('📂 เคยได้แล้ว: 🪪 บัตรประชาชน (19/12/2569)')
    const b = calls.find(c => c.method === 'PATCH' && c.url.includes('/line_doc_binds/U_B'))
    expect(b.body.fields.customerId.stringValue).toBe('C1')
  })

  it('bound seller sends slip photo → filed to that customer without asking', async () => {
    mock({ customers: [] }, { sellers: { U_B: 'บี' }, binds: { U_B: { customerId: 'C1', name: 'วิภา สุขใจ', until: '2099-01-01T00:00:00Z' } } })
    aiText = JSON.stringify({ category: 'receipt', title: 'สลิปเงินเดือน', summary: 'เงินเดือน 35,000', keyPoints: [], customer: null })
    const r = await send({ type: 'image', id: 'm5' }, 'U_B')
    expect(r.text).toContain('✅ ตรงกับลูกค้าในระบบ: วิภา สุขใจ')
    expect(r.quick[0].label).toBe('✅ บันทึก')
    const ad = posted('ai_documents')[0].body.fields
    expect(ad.category.stringValue).toBe('customer_doc')
    expect(ad.pending.mapValue.fields.boundId.stringValue).toBe('C1')
    expect(calls.find(c => c.url.includes(':generateContent')).body.contents[0].parts.at(-1).text).toContain('วิภา สุขใจ')
  })

  it('save a bound doc → note goes to bound customer', async () => {
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, boundId: S('C1'), customer: { mapValue: { fields: { name: S('วิภา สุขใจ'), docTypes: { arrayValue: { values: [S('สลิปเงินเดือน')] } } } } } } } }
    mock({ ai_documents: [['D3', { code: S('bnd33'), status: S('read'), category: S('customer_doc'), title: S('สลิป'), lineUserId: S('U_B'), pending: pend }]], customers: [] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร bnd33' }, 'U_B')
    expect(r.text).toContain('🪪 บันทึกในแฟ้ม วิภา สุขใจ')
    expect(posted('customer_notes')[0].body.fields.customerId.stringValue).toBe('C1')
  })

  it('อ่าน <pasted announcement> → AI reads text', async () => {
    mock({}); aiText = campaign
    const r = await send({ type: 'text', text: 'อ่านประกาศนี้\nแคมเปญ DEEPAL S07 เดือนธันวาคม ลดเงินสด 30,000 บาท ดอกเบี้ย 0% 48 งวด ถึง 31/12/2569 เงื่อนไขตามที่บริษัทกำหนด' })
    expect(r.text).toContain('📥 อ่านแล้ว')
    const g = calls.find(c => c.url.includes(':generateContent'))
    expect(g.body.contents[0].parts[0].text).toContain('ลดเงินสด 30,000')
    expect(posted('ai_documents')[0].body.fields.kind.stringValue).toBe('paste')
  })

  it('เอกสารล่าสุด lists my docs', async () => {
    mock({ ai_documents: [['D1', { title: S('โปร ธ.ค.'), category: S('campaign'), status: S('saved'), lineUserId: S('U_B'), createdAt: { timestampValue: '2026-12-20T03:00:00Z' } }]] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'เอกสารล่าสุด' }, 'U_B')
    expect(r.text).toContain('📥 เอกสารที่ AI อ่านล่าสุด 1 รายการ')
  })

  it('rival quote photo → compare with our promo + ask-discount button for sure customer', async () => {
    mock({
      customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), phone: S('0899998888'), assignedTo: S('บี') }]],
      sales_programs: [['P1', { type: S('brand'), title: S('ลด S07'), brand: S('DEEPAL'), models: { arrayValue: { values: [S('S07')] } }, amount: { integerValue: '30000' }, dateFrom: S('2026-01-01'), dateTo: S('2099-12-31'), status: S('active') }]],
    }, { sellers: { U_B: 'บี' } })
    aiText = JSON.stringify({ category: 'rival_quote', title: 'ใบเสนอราคา ร้าน X', summary: 'ลด 50,000', rival: { dealer: 'ร้าน X', brand: 'DEEPAL', model: 'S07', discount: 50000 }, customer: { name: 'วิภา สุขใจ', phone: '0899998888' } })
    const r = await send({ type: 'image', id: 'm7' }, 'U_B')
    expect(r.text).toContain('🥊 ร้าน X · DEEPAL S07 · ลด 50,000 บาท')
    expect(r.text).toContain('💪 โปรเราวันนี้: ส่วนลด 30,000 บาท')
    expect(r.text).toContain('ร้านอื่นลดมากกว่าเรา 20,000 บาท')
    expect(r.quick.filter(q => !q.label.startsWith('💬')).map(q => q.label)).toEqual(['✅ บันทึก', '🙏 ขอส่วนลดเพิ่ม', '📄 ออกใบเสนอสู้'])
    expect(r.quick[1].text).toBe('ขอส่วนลด วิภา 20000')
    expect(r.quick[2].text).toBe('ออกใบเสนอ วิภา S07')
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand(r.quick[2].text).type).toBe('quotecreate')
    const ad = posted('ai_documents')[0].body.fields
    expect(ad.pending.mapValue.fields.rival.mapValue.fields.discount.integerValue).toBe('50000')
    expect(ad.memory.stringValue).toBe('')
  })

  it('registration book → save creates trade-in appraisal in customer file', async () => {
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, car: { mapValue: { fields: { brand: S('Honda'), model: S('City'), year: { integerValue: '2018' }, plate: S('กข 1234'), province: S('กรุงเทพมหานคร') } } }, customer: { mapValue: { fields: { name: S('วิภา สุขใจ'), docTypes: { arrayValue: { values: [S('เล่มทะเบียนรถ')] } } } } } } } }
    mock({ ai_documents: [['D4', { code: S('car44'), status: S('read'), category: S('trade_in'), title: S('เล่มทะเบียน'), lineUserId: S('U_B'), pending: pend }]], customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), assignedTo: S('บี') }]], trade_ins: [] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร car44' }, 'U_B')
    expect(r.text).toContain('🔄 เพิ่มรถเทิร์น Honda City 2018 (รอประเมิน)')
    expect(r.text).toContain('"รถเทิร์น วิภา 3 แสน"')
    const t = posted('trade_ins')[0].body.fields
    expect(t.status.stringValue).toBe('appraisal')
    expect(t.customerId.stringValue).toBe('C1')
    expect(t.plate.stringValue).toBe('กข 1234 กรุงเทพมหานคร')
    expect(posted('customer_notes')[0].body.fields.text.stringValue).toContain('🔄 รถเทิร์น')
  })

  it('approval letter with no application in the app → the open booking gets the result (v1.0.2841)', async () => {
    const fin = { mapValue: { fields: { result: S('approved'), bank: S('กสิกร'), loanAmount: { integerValue: '650000' } } } }
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, finance: fin, customer: { mapValue: { fields: { name: S('วิภา สุขใจ') } } } } } }
    mock({ ai_documents: [['D9', { code: S('fin98'), status: S('read'), category: S('finance_result'), title: S('ผลอนุมัติ'), lineUserId: S('U_B'), pending: pend }]], customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), assignedTo: S('บี') }]],
      finance_applications: [], bookings: [['B1', { bookingNo: S('BK1'), custName: S('วิภา สุขใจ'), customerId: S('C1'), status: S('ยอดจองคงค้าง'), finStatus: S('รอผล'), financeAmount: { integerValue: '700000' }, down: { integerValue: '200000' } }]] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร fin98' }, 'U_B')
    expect(r.text).toContain('🏦 ผลไฟแนนซ์ วิภา สุขใจ'); expect(r.text).toContain('ใบจอง BK1 ช่องไฟแนนซ์เป็น "ผ่าน"')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/bookings/B1')).body.fields
    expect(p.finStatus.stringValue).toBe('ผ่าน'); expect(p.finRecheck.stringValue).toContain('50,000')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/finance_applications/'))).toBe(false)
    expect(posted('followups')).toHaveLength(1)
  })
  it('finance approval letter → app approved with amounts + customer message box (v1.0.2532)', async () => {
    const fin = { mapValue: { fields: { result: S('approved'), bank: S('กสิกร'), loanAmount: { integerValue: '650000' }, monthly: { integerValue: '12450' }, months: { integerValue: '72' }, rate: { doubleValue: 2.49 } } } }
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, finance: fin, customer: { mapValue: { fields: { name: S('วิภา สุขใจ'), docTypes: { arrayValue: { values: [S('ผลพิจารณาไฟแนนซ์')] } } } } } } } }
    mock({ ai_documents: [['D9', { code: S('fin99'), status: S('read'), category: S('finance_result'), title: S('ผลอนุมัติ'), lineUserId: S('U_B'), pending: pend }]], customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), assignedTo: S('บี') }]],
      finance_applications: [['F0', { custName: S('วิภา สุขใจ'), customerId: S('C1'), bank: S('SCB'), status: S('submitted'), submittedDate: S('2026-12-15') }], ['F1', { custName: S('วิภา สุขใจ'), customerId: S('C1'), bank: S('KBank Leasing'), status: S('submitted'), submittedDate: S('2026-12-10') }]] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร fin99' }, 'U_B')
    expect(r.text).toContain('🏦 ใบยื่นไฟแนนซ์ วิภา สุขใจ (KBank Leasing) → ✅ อนุมัติ')
    expect(r.text).toContain('👉 ขั้นต่อไป: นัดวิภาเซ็นสัญญาไฟแนนซ์')
    expect(r.text).toContain('ข่าวดีครับ ไฟแนนซ์ KBank Leasing อนุมัติแล้ว')
    expect(replies.at(-1).messages.length).toBeGreaterThanOrEqual(3)
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/finance_applications/F1'))
    expect(p.body.fields.status.stringValue).toBe('approved')
    expect(p.body.fields.monthlyPayment.integerValue).toBe('12450')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/finance_applications/F0'))).toBe(false)
    const ad = calls.filter(c => c.method === 'PATCH' && c.url.includes('/ai_documents/D9')).at(-1).body.fields
    expect(ad.savedTo.mapValue.fields.finResult.mapValue.fields.id.stringValue).toBe('F1')
    expect(r.text).toContain('📅 นัดโทรวันนี้ให้ บี แล้ว')
    expect(posted('followups')[0].body.fields.note.stringValue).toContain('อนุมัติแล้ว')
    expect(ad.savedTo.mapValue.fields.finResult.mapValue.fields.followupId.stringValue).toBe('NEW_followups')
  })

  it('finance rejection from another bank with no app → keeps result in file, hints how to open one (v1.0.2532)', async () => {
    const fin = { mapValue: { fields: { result: S('rejected'), bank: S('ทิสโก้'), reason: S('ภาระหนี้สูง') } } }
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, finance: fin, customer: { mapValue: { fields: { name: S('วิภา สุขใจ') } } } } } }
    mock({ ai_documents: [['D8', { code: S('fin88'), status: S('read'), category: S('finance_result'), title: S('ผลพิจารณา'), lineUserId: S('U_B'), pending: pend }]], customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), assignedTo: S('บี') }]],
      finance_applications: [['F1', { custName: S('วิภา สุขใจ'), customerId: S('C1'), bank: S('KBank Leasing'), status: S('submitted'), submittedDate: S('2026-12-10') }]] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร fin88' }, 'U_B')
    expect(r.text).toContain('ยังไม่มีใบยื่นไฟแนนซ์ ทิสโก้ ของ วิภา สุขใจ')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/finance_applications/'))).toBe(false)
    expect(posted('customer_notes')[0].body.fields.text.stringValue).toContain('ไม่ผ่าน')
  })

  it('deposit slip → booking queued for finance check with slip details (v1.0.2533)', async () => {
    const slip = { mapValue: { fields: { amount: { integerValue: '5000' }, paidAt: S('2026-12-20T14:05'), bank: S('กสิกร'), ref: S('ABCD') } } }
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, slip, customer: { mapValue: { fields: { name: S('วิภา สุขใจ') } } } } } }
    mock({ ai_documents: [['D7', { code: S('slp77'), status: S('read'), category: S('payment_slip'), title: S('สลิปโอน'), lineUserId: S('U_B'), pending: pend }]], customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), assignedTo: S('บี') }]],
      bookings: [['BK1', { custName: S('วิภา สุขใจ'), bookingNo: S('BK-001'), status: S('จอง'), bookingDeposit: { integerValue: '5000' } }]] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร slp77' }, 'U_B')
    expect(r.text).toContain('💸 แจ้งการเงินตรวจยอดโอนแล้ว — ใบจอง BK-001 วิภา สุขใจ (ตรงกับเงินจอง)')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/bookings/BK1')).body.fields
    expect(p.paymentVerifyStatus.stringValue).toBe('รอการเงินยืนยัน')
    expect(p.paymentSlip.mapValue.fields.ref.stringValue).toBe('ABCD')
  })

  it('a failed write is said out loud, not hidden behind "saved" (v1.0.2801)', async () => {
    const slip = { mapValue: { fields: { amount: { integerValue: '5000' }, paidAt: S('2026-12-20T14:05'), bank: S('กสิกร'), ref: S('ABCD') } } }
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, slip, customer: { mapValue: { fields: { name: S('วิภา สุขใจ') } } } } } }
    mock({ ai_documents: [['D7', { code: S('slp78'), status: S('read'), category: S('payment_slip'), title: S('สลิปโอน'), lineUserId: S('U_B'), pending: pend }]], customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), assignedTo: S('บี') }]],
      bookings: [['BK1', { custName: S('วิภา สุขใจ'), bookingNo: S('BK-001'), status: S('จอง'), bookingDeposit: { integerValue: '5000' } }]] }, { sellers: { U_B: 'บี' } })
    globalThis.__failPatch = '/bookings/'
    try {
      const r = await send({ type: 'text', text: 'บันทึกเอกสาร slp78' }, 'U_B')
      expect(r.text).toContain('⚠️ บันทึกได้บางส่วน')
      expect(r.text).toContain('บันทึกไม่สำเร็จ: ใบจอง')
      expect(r.text).not.toContain('แจ้งการเงินตรวจยอดโอนแล้ว')
      expect(r.text).not.toContain('ยังไม่พบใบจอง')
    } finally { globalThis.__failPatch = '' }
  })

  it('insurance policy → renewal list entry (v1.0.2536)', async () => {
    const ins = { mapValue: { fields: { insurer: S('วิริยะ'), type: S('class1'), premium: { integerValue: '18000' }, expiryDate: S('2027-12-01'), plate: S('1กข 1234') } } }
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, insurance: ins, customer: { mapValue: { fields: { name: S('วิภา สุขใจ') } } } } } }
    mock({ ai_documents: [['D6', { code: S('ins66'), status: S('read'), category: S('insurance_policy'), title: S('กรมธรรม์'), lineUserId: S('U_B'), pending: pend }]], customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), assignedTo: S('บี') }]], insurance_renewals: [] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร ins66' }, 'U_B')
    expect(r.text).toContain('🛡️ เพิ่มในรายการต่อประกันแล้ว (หมด 01/12/2570')
    const f = posted('insurance_renewals')[0].body.fields
    expect(f.customerId.stringValue).toBe('C1')
    expect(f.salesperson.stringValue).toBe('บี')
  })

  it('chat screenshot → needs + reply draft box; save fills empty model/heat (v1.0.2541)', async () => {
    mock({ customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), assignedTo: S('บี') }]] }, { sellers: { U_B: 'บี' } })
    aiText = JSON.stringify({ category: 'chat_capture', title: 'แชตคุณวิภา', summary: 'ถามดาวน์', chat: { model: 'DEEPAL S07', interest: 'hot', questions: ['ดาวน์ต่ำสุด'], reply: 'สวัสดีครับคุณวิภา ดาวน์เริ่ม 15% ครับ' }, customer: { name: 'วิภา สุขใจ' } })
    const r = await send({ type: 'image', id: 'm77' }, 'U_B')
    expect(r.text).toContain('💬 ลูกค้าอยากได้: 🚗 DEEPAL S07 · 🔥 Hot')
    expect(r.text).toContain('💬 ร่างข้อความตอบลูกค้า (กดค้างที่กล่องถัดไป → คัดลอก)\nสวัสดีครับคุณวิภา ดาวน์เริ่ม 15% ครับ')
    expect(r.quick[0].label).toBe('✅ บันทึก')
  })

  it('saving a chat screenshot with open questions → follow-up today (v1.0.2639)', async () => {
    const { toFsValue } = await import('./handoffAck.js')
    const pend = toFsValue({ programs: [], customer: { name: 'วิภา สุขใจ', phone: '', docTypes: ['แคปแชต'] }, chat: { model: 'DEEPAL S07', interest: 'hot', questions: ['ดาวน์ต่ำสุด'], nextStep: 'ส่งตารางค่างวด' } })
    mock({ ai_documents: [['D7', { code: S('chat7'), status: S('read'), category: S('chat_capture'), title: S('แชต'), lineUserId: S('U_B'), pending: pend }]], customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), assignedTo: S('บี') }]] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร chat7' }, 'U_B')
    expect(r.text).toContain('📅 นัดตอบแชตวันนี้ให้ บี แล้ว')
    const f = posted('followups')[0].body.fields
    expect(f.note.stringValue).toBe('💬 ตอบคำถามลูกค้า: ดาวน์ต่ำสุด · ส่งตารางค่างวด')
    expect(f.customerId.stringValue).toBe('C1')
  })

  it('saving a complaint chat → complaint row + call today + owner told (v1.0.2874)', async () => {
    const { toFsValue } = await import('./handoffAck.js')
    const pend = toFsValue({ programs: [], customer: { name: 'วิภา สุขใจ', phone: '', docTypes: ['แคปแชต'] }, chat: { interest: 'cold', questions: [], nextStep: '', complaint: { subject: 'รถมีรอยที่ประตู', detail: 'รับรถเมื่อวาน', category: 'product', urgent: true } } })
    mock({ ai_documents: [['D8', { code: S('chat8'), status: S('read'), category: S('chat_capture'), title: S('แชต'), lineUserId: S('U_B'), pending: pend }]], customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), assignedTo: S('บี') }]] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร chat8' }, 'U_B')
    expect(r.text).toContain('📢 เปิดเรื่องร้องเรียน "รถมีรอยที่ประตู" แล้ว')
    expect(posted('complaints')[0].body.fields).toMatchObject({ customerId: S('C1'), priority: S('critical'), status: S('open') })
    expect(posted('followups').length).toBe(1)
    expect(posted('followups')[0].body.fields.purpose.stringValue).toBe('ลูกค้าร้องเรียน')
  })

  it('LINE "หา วิภา" shows the competitor quote she brought', async () => {
    mock({
      customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), phone: S('0899998888'), assignedTo: S('บี'), stage: S('lead') }]],
      ai_documents: [['D9', { category: S('rival_quote'), status: S('saved'), rival: { mapValue: { fields: { dealer: S('ร้าน X'), brand: S('DEEPAL'), model: S('S07'), discount: { integerValue: '50000' } } } }, savedTo: { mapValue: { fields: { customerId: S('C1') } } }, createdAt: { timestampValue: new Date().toISOString() } }]],
    })
    const r = await send({ type: 'text', text: 'หา วิภา' })
    expect(r.text).toContain('วิภา')
    expect(r.text).toContain('🥊 ร้าน X · DEEPAL S07 · ลด 50,000 บาท')
  })

  it('slow read: expired reply token → result pushed instead', async () => {
    mock({}); aiText = campaign
    globalThis.__replyExpired = true
    try {
      await send({ type: 'image', id: 'm8' })
      const push = calls.find(c => c.url.includes('/message/push'))
      expect(push.body.to).toBe('OWNER')
      expect(push.body.messages[0].text).toContain('📥 อ่านแล้ว')
    } finally { globalThis.__replyExpired = false }
  })

  it('booth sign-up sheet photo → save adds new leads, skips existing', async () => {
    const L = (n, ph) => ({ mapValue: { fields: { name: S(n), phone: S(ph), model: S('S07') } } })
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, leads: { arrayValue: { values: [L('มานี ดีใจ', '0811112222'), L('สมศรี มีสุข', '0899998888')] } } } } }
    mock({ ai_documents: [['D5', { code: S('lead5'), status: S('read'), category: S('lead_list'), title: S('ใบลงทะเบียนบูธ'), lineUserId: S('U_B'), pending: pend }]], customers: [['C7', { firstName: S('สมศรี'), phone: S('0899998888'), assignedTo: S('ซี') }]] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร lead5' }, 'U_B')
    expect(r.text).toContain('👥 เพิ่มลีดใหม่ 1 คน · มีอยู่แล้ว 1 คน')
    const c = calls.filter(x => x.method === 'POST' && /\/documents\/customers\?documentId=/.test(x.url))
    expect(c.length).toBe(1)
    expect(c[0].body.fields.firstName.stringValue).toBe('มานี')
    expect(c[0].body.fields.assignedTo.stringValue).toBe('บี')
  })

  it('follow-up notebook → notes + next call for existing customers (v1.0.2876)', async () => {
    const next = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10)
    const L = (n, ph, note) => ({ mapValue: { fields: { name: S(n), phone: S(ph), note: S(note), next: S(next) } } })
    const pend = { mapValue: { fields: { leads: { arrayValue: { values: [L('วิภา', '', 'ขอคุยกับสามีก่อน'), L('สมศรี มีสุข', '0899998888', 'รอโบนัส')] } } } } }
    mock({ ai_documents: [['D5', { code: S('lead5'), status: S('read'), category: S('lead_list'), title: S('สมุดติดตาม'), lineUserId: S('U_B'), pending: pend }]], customers: [['C7', { firstName: S('สมศรี'), phone: S('0899998888'), assignedTo: S('ซี') }], ['C8', { firstName: S('วิภา'), phone: S('0811111111'), assignedTo: S('บี') }]] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร lead5' }, 'U_B')
    expect(r.text).toContain('📒 จดผลคุยลงแฟ้มลูกค้าเดิม 1 คน · นัดติดตามตามวันที่เขียน 1 นัด')
    const n = calls.filter(x => x.method === 'POST' && /customer_notes/.test(x.url)), f = calls.filter(x => x.method === 'POST' && /followups/.test(x.url))
    expect(n.map(x => x.body.fields.customerId.stringValue)).toEqual(['C8'])
    expect(f[0].body.fields.dueDate.stringValue).toBe(next)
  })

  it('booth sheet while a booth event runs → leads tagged with that event (v1.0.2646)', async () => {
    const L = (n, ph) => ({ mapValue: { fields: { name: S(n), phone: S(ph), model: S('S07') } } })
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, leads: { arrayValue: { values: [L('มานี ดีใจ', '0811112222')] } } } } }
    const t = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    mock({ ai_documents: [['D6', { code: S('lead6'), status: S('read'), category: S('lead_list'), title: S('ใบลงทะเบียนบูธ'), lineUserId: S('U_B'), pending: pend }]], marketing_events: [['EV1', { title: S('บูธเวสต์เกต'), type: S('booth'), startDate: S(t), endDate: S(t), status: S('planned') }]] }, { sellers: { U_B: 'บี' } })
    await send({ type: 'text', text: 'บันทึกเอกสาร lead6' }, 'U_B')
    const c = calls.filter(x => x.method === 'POST' && /\/documents\/customers\?documentId=/.test(x.url))
    expect(c[0].body.fields.eventId.stringValue).toBe('EV1')
    expect(c[0].body.fields.eventName.stringValue).toBe('บูธเวสต์เกต')
    expect(c[0].body.fields.source.stringValue).toBe('event')
  })

  it('unsaved read older than 3 days → pending (customer phone) wiped, code says expired (v1.0.2516)', async () => {
    const pend = { mapValue: { fields: { customer: { mapValue: { fields: { name: S('วิภา'), phone: S('0812345678') } } } } } }
    mock({ ai_documents: [['OLD', { code: S('old77'), status: S('read'), category: S('customer_doc'), lineUserId: S('U_B'), createdAt: S('2026-12-01T03:00:00.000Z'), pending: pend }]] }, { sellers: { U_B: 'บี' } }); aiText = JSON.stringify({ category: 'knowledge', title: 'x', summary: 'y' })
    await send({ type: 'image', id: 'm9' }, 'U_B')
    const wipe = calls.find(c => c.method === 'PATCH' && c.url.includes('/ai_documents/OLD'))
    expect(wipe.body.fields.pending.nullValue).toBe(null)
    expect(wipe.body.fields.status.stringValue).toBe('expired')
    mock({ ai_documents: [['OLD', { code: S('old77'), status: S('expired'), lineUserId: S('U_B') }]] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร old77' }, 'U_B')
    expect(r.text).toContain('หมดอายุ')
  })

  it('price list photo → diff vs catalog + owner one-tap update (v1.0.2518)', async () => {
    mock({}); aiText = JSON.stringify({ category: 'price_list', title: 'ราคา DEEPAL ม.ค.', summary: 'ราคาใหม่', prices: [{ brand: 'DEEPAL', model: 'S05', variant: 'BEV LITE', price: 779000 }, { brand: 'DEEPAL', model: 'S05', variant: 'BEV PLUS', price: 849000 }] })
    const r = await send({ type: 'image', id: 'mp' })
    expect(r.text).toContain('💰 ราคาในแอปไม่ตรงกับเอกสาร 1 รุ่น')
    expect(r.text).toContain('799,000 → 779,000 (-20,000)')
    const q = r.quick.find(x => x.label === '💰 อัปเดตราคาในแอป')
    expect(q.text).toMatch(/^อัปเดตราคา [a-z2-9]{5}$/)
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/ai_documents/NEW_ai_documents') && c.body.fields.priceChanges)).toBe(true)
    // seller sees no button
    mock({}, { sellers: { U_B: 'บี' } })
    const r2 = await send({ type: 'image', id: 'mp2' }, 'U_B')
    expect(r2.quick.some(x => /ราคา/.test(x.label))).toBe(false)
    // owner taps update
    const ch = { arrayValue: { values: [{ mapValue: { fields: { id: S('DPL-S05B1'), name: S('Deepal S05 BEV LITE'), brand: S('Deepal'), model: S('S05'), variant: S('BEV LITE'), oldPrice: { integerValue: '799000' }, newPrice: { integerValue: '779000' }, diff: { integerValue: '-20000' } } } }] } }
    mock({ ai_documents: [['DP', { code: S('prc22'), status: S('saved'), category: S('price_list'), lineUserId: S('OWNER'), priceChanges: ch }]], quotations: [['Q1', { status: S('sent'), brand: S('Deepal'), model: S('S05'), variant: S('BEV LITE'), customerName: S('วิภา'), salesperson: S('บี'), validUntil: S('2099-01-31') }]] })
    const r3 = await send({ type: 'text', text: 'อัปเดตราคา prc22' })
    expect(r3.text).toContain('✅ อัปเดตราคารถในแอปแล้ว 1 รุ่น')
    expect(r3.text).toContain('🎉 ราคาลด — ลูกค้า 1 คน')
    expect(r3.text).toContain('- วิภา · Deepal S05 BEV LITE · บี')
    const ov = posted('vehicle_catalog_overrides')[0].body.fields
    expect(ov.vehicleId.stringValue).toBe('DPL-S05B1')
    expect(Number(ov.price.integerValue)).toBe(779000)
    const upd = calls.find(c => c.method === 'PATCH' && c.url.includes('/ai_documents/DP'))
    expect(upd.body.fields.priceUpdates.arrayValue.values.length).toBe(1)
    // seller cannot
    mock({ ai_documents: [['DP', { code: S('prc22'), status: S('saved'), lineUserId: S('U_B'), priceChanges: ch }]] }, { sellers: { U_B: 'บี' } })
    expect((await send({ type: 'text', text: 'อัปเดตราคา prc22' }, 'U_B')).text).toContain('🔒')
  })

  it('LINE doc gets the sender company (v1.0.2520)', async () => {
    mock({ staff: [['st1', { firstName: S('บี'), companyId: S('c9') }]] }, { sellers: { U_B: 'บี' } }); aiText = JSON.stringify({ category: 'knowledge', title: 'ประกาศ', summary: 'x' })
    await send({ type: 'image', id: 'mc' }, 'U_B')
    expect(posted('ai_documents')[0].body.fields.companyId.stringValue).toBe('c9')
  })

  it('ใครเอาใบเสนอร้านอื่นมาบ้าง → list who still needs our quote (v1.0.2522)', async () => {
    for (const q of ['ใครเอาใบเสนอร้านอื่นมาบ้าง', 'ใบเสนอคู่แข่ง', 'ลูกค้าเทียบราคากับร้านอื่น', 'ใบเสนอราคาร้านอื่น มีใครบ้าง', '🥊 ใบเสนอคู่แข่ง']) expect(isRivalListQuestion(q)).toBe(true)
    for (const q of ['ออกใบเสนอ วิภา S07', 'ใบเสนอวิภา', 'ใบเสนอค้าง']) expect(isRivalListQuestion(q)).toBe(false)
    const now = new Date().toISOString()
    const R = { mapValue: { fields: { dealer: S('โชว์รูม X'), brand: S('DEEPAL'), model: S('S07'), discount: { integerValue: '50000' } } } }
    mock({ ai_documents: [['A1', { category: S('rival_quote'), status: S('saved'), rival: R, savedTo: { mapValue: { fields: { customerId: S('C1') } } }, createdAt: { timestampValue: now } }], ['A2', { category: S('rival_quote'), status: S('saved'), rival: R, savedTo: { mapValue: { fields: { customerId: S('C2') } } }, createdAt: { timestampValue: now } }]],
      customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), assignedTo: S('บี') }], ['C2', { firstName: S('มานี'), assignedTo: S('ซี') }]], quotations: [] }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'ใครเอาใบเสนอร้านอื่นมาบ้าง' }, 'U_B')
    expect(r.text).toContain('(30 วัน): 1 คน')
    expect(r.text).toContain('- วิภา สุขใจ · DEEPAL S07 · โชว์รูม X ลด 50,000')
    expect(r.text).not.toContain('มานี')
    const o = await send({ type: 'text', text: 'ใบเสนอคู่แข่ง' })
    expect(o.text).toContain('(30 วัน): 2 คน')
    expect(o.text).toContain(' · ซี')
  })

  it('saving a new finance rate lists open quotes that get cheaper (v1.0.2529)', async () => {
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    const end = new Date(Date.parse(today) + 10 * 864e5).toISOString().slice(0, 10)
    const rate = (d, m, r) => ({ mapValue: { fields: { down: { integerValue: String(d) }, months: { integerValue: String(m) }, rate: { doubleValue: r } } } })
    const pend = { mapValue: { fields: { programs: { arrayValue: { values: [{ mapValue: { fields: { type: S('finance'), title: S('เรทใหม่'), brand: S('DEEPAL'), models: S('S07'), financeCo: S('KBank'), dateFrom: S(today), dateTo: S(end), rates: { arrayValue: { values: [rate(20, 60, 1.99)] } } } } }] } } } } }
    mock({ ai_documents: [['DF', { code: S('fin22'), status: S('read'), category: S('finance_rate'), title: S('เรท KBank'), lineUserId: S('OWNER'), pending: pend }]],
      quotations: [['Q1', { status: S('sent'), brand: S('DEEPAL'), model: S('S07'), term: { integerValue: '60' }, rate: { doubleValue: 2.99 }, finalPrice: { integerValue: '1200000' }, downPayment: { integerValue: '240000' }, customerName: S('วิภา'), salesperson: S('บี'), validUntil: S(end) }]] })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร fin22' })
    expect(r.text).toContain('💸 ดอกเบี้ยใหม่ถูกกว่าใบเสนอที่ลูกค้าถืออยู่ 1 ใบ')
    expect(r.text).toContain('- วิภา · DEEPAL S07 · 2.99% → 1.99% (KBank) · ถูกลง ~800/เดือน · บี')
  })

  it('owner assigns booth leads to a registered seller: บันทึกเอกสาร CODE ให้ บี (v1.0.2531)', async () => {
    expect(parseDocCmd('บันทึกเอกสาร lead5 ให้ บี')).toEqual({ act: 'save', code: 'lead5', pick: 0, to: 'บี' })
    const L = (n, ph) => ({ mapValue: { fields: { name: S(n), phone: S(ph), model: S('S07') } } })
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, leads: { arrayValue: { values: [L('มานี ดีใจ', '0811112222')] } } } } }
    const data = { ai_documents: [['D5', { code: S('lead5'), status: S('read'), category: S('lead_list'), title: S('ใบลงทะเบียนบูธ'), lineUserId: S('OWNER'), pending: pend }]], customers: [], line_sales_targets: [['U_B', { name: S('บี สมใจ') }], ['U_C', { name: S('ซี') }]] }
    mock(data)
    const bad = await send({ type: 'text', text: 'บันทึกเอกสาร lead5 ให้ ดี' })
    expect(bad.text).toContain('ไม่พบเซลส์ชื่อ "ดี"')
    expect(calls.some(x => x.method === 'POST' && /\/documents\/customers\?documentId=/.test(x.url))).toBe(false)
    mock(data)
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร lead5 ให้ บี' })
    expect(r.text).toContain('ผู้ดูแล บี สมใจ (นัดติดตามให้แล้ว)')
    const c = calls.filter(x => x.method === 'POST' && /\/documents\/customers\?documentId=/.test(x.url))
    expect(c[0].body.fields.assignedTo.stringValue).toBe('บี สมใจ')
  })

  it('owner can tap ➕ ลีดใหม่ (unassigned lead) (v1.0.2516)', async () => {
    mock({ customers: [] })
    const r = await send({ type: 'text', text: 'ลีดใหม่ มานี ดีใจ 0811112222' })
    expect(r.text).toContain('✅ เพิ่มลีดแล้ว')
    expect(r.text).toContain('ยังไม่มีเซลส์ดูแล')
  })
})

describe('stalePendingIds', () => {
  it('only unsaved docs with pending older than the cut', () => {
    const now = '2026-12-20T10:00:00.000Z'
    const docs = [
      { id: 'a', pending: {}, status: 'read', createdAt: '2026-12-16T10:00:00.000Z' },
      { id: 'b', pending: {}, status: 'read', createdAt: '2026-12-19T10:00:00.000Z' },
      { id: 'c', pending: {}, status: 'saved', createdAt: '2026-12-01T10:00:00.000Z' },
      { id: 'd', pending: null, status: 'read', createdAt: '2026-12-01T10:00:00.000Z' },
    ]
    expect(stalePendingIds(docs, now)).toEqual(['a', 'c']) // (v1.0.2919) บันทึกแบบไม่รู้เจ้าของก็ล้างผลอ่านเมื่อครบ 3 วัน
  })
})

import { parseClaimRequest } from '../src/utils/leaveNotice.js'
describe('receipt quick claim (v1.0.2631)', () => {
  it('docReadReply offers ขอเบิก that the old claim command understands', () => {
    const r = docReadReply({ category: 'receipt', title: 'ใบเสร็จ', summary: '', keyPoints: [], programs: [], receipt: { vendor: 'PTT', amount: 1500, date: '2026-12-20', cat: 'fuel', what: 'น้ำมันรถทดลองขับ 2 คัน', vat: false } }, { code: 'abcde' })
    const q = r.quick.find(x => x.label === '🧾 ขอเบิก')
    expect(r.text).toContain('🧾 PTT')
    expect(parseClaimRequest(q.text)).toMatchObject({ cat: 'fuel', amount: 1500 })
  })
  it('no claim button above 20,000', () => {
    const r = docReadReply({ category: 'receipt', title: 'ใบแจ้งหนี้', summary: '', keyPoints: [], programs: [], receipt: { vendor: 'X', amount: 50000, cat: 'other' } }, { code: 'abcde' })
    expect(r.quick.some(x => x.label === '🧾 ขอเบิก')).toBe(false)
  })
})

describe('LINE voice + licence (v1.0.2669/2671)', () => {
  it('owner voice message → audio/mp4 inline to Gemini, chat summary reply', async () => {
    mock({}); aiText = JSON.stringify({ category: 'chat_capture', title: 'คุยลูกค้า', summary: 'สนใจ Seal', chat: { model: 'Seal', interest: 'hot', reply: 'ขอบคุณครับ' }, customer: { name: 'มานี' } })
    const r = await send({ type: 'audio', id: 'a1', duration: 30000, contentProvider: { type: 'line' } })
    const g = calls.find(c => c.url.includes(':generateContent'))
    expect(g.body.contents[0].parts[0].inlineData.mimeType).toBe('audio/mp4')
    expect(r.text).toContain('Seal')
  })
  it('save licence doc → upcoming test drive patched licenseOk', async () => {
    const pend = { mapValue: { fields: { programs: { arrayValue: {} }, customer: { mapValue: { fields: { name: S('วิภา สุขใจ'), phone: S('0899998888'), docTypes: { arrayValue: { values: [S('ใบขับขี่')] } }, licenseExpiry: S('2030-05-01') } } } } } }
    const soon = new Date(Date.now() + 3 * 864e5 + 7 * 36e5).toISOString().slice(0, 10)
    mock({
      ai_documents: [['D7', { code: S('lic77'), status: S('read'), category: S('customer_doc'), title: S('ใบขับขี่'), lineUserId: S('U_B'), fileName: S('lic.jpg'), pending: pend }]],
      customers: [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), phone: S('089-999-8888'), assignedTo: S('บี') }]],
      test_drives: [['T1', { customerId: S('C1'), date: S(soon), status: S('scheduled') }]],
    }, { sellers: { U_B: 'บี' } })
    const r = await send({ type: 'text', text: 'บันทึกเอกสาร lic77' }, 'U_B')
    expect(r.text).toContain('🪪 ใบขับขี่ใช้ได้ถึง')
    const tp = calls.find(c => c.method === 'PATCH' && c.url.includes('/test_drives/T1'))
    expect(tp.body.fields.licenseOk.booleanValue).toBe(true)
  })
})

describe('LINE: paper booking form + competitor promo (v1.0.2691/2692/2687)', () => {
  it('seller sends booking form that differs → reply lists diffs, owner gets a push', async () => {
    mock({ bookings: [['B1', { bookingNo: S('BK-77'), custName: S('วิภา สุขใจ'), price: { integerValue: '1099000' }, bookingDeposit: { integerValue: '10000' } }]] }, { sellers: { U2: 'บี' } })
    aiText = JSON.stringify({ category: 'booking_form', title: 'ใบจอง BK-77', summary: 'ใบจอง', keyPoints: [], booking: { bookingNo: 'BK-77', price: 1050000, deposit: 10000 }, customer: { name: 'วิภา สุขใจ', docTypes: ['ใบจอง'] } })
    const r = await send({ type: 'image', id: 'm7' }, 'U2')
    expect(r.text).toContain('ไม่ตรงกับใบจอง BK-77')
    expect(r.text).toContain('ราคารถ: กระดาษ 1,050,000 / ในแอป 1,099,000')
    expect(r.text).toContain('🔔 แจ้งเจ้าของ')
    const push = calls.find(c => c.url.includes('/message/push') && c.body.to === 'OWNER')
    expect(push.body.messages[0].text).toContain('ส่งโดย บี')
  })
  it('poster of a brand we have no campaigns for → 📢 rival promo, no campaign to save', async () => {
    mock({ sales_programs: [['P1', { brand: S('DEEPAL') }]] })
    aiText = JSON.stringify({ category: 'campaign', title: 'MG ลดแรง', brand: 'MG', summary: 'MG4 ลด 50,000', keyPoints: [], memory: 'MG4 ลด 50,000', programs: [{ type: 'brand', brand: 'MG', title: 'MG4 ลด', amount: 50000 }] })
    const r = await send({ type: 'image', id: 'm8' })
    expect(r.text).toContain('📢 ยี่ห้อ MG')
    expect(r.text).not.toContain('พบแคมเปญ')
    const g = calls.find(c => c.url.includes(':generateContent'))
    expect(g.body.contents[0].parts.at(-1).text).toContain('ยี่ห้อที่โชว์รูมเราขาย: DEEPAL')
    expect(posted('ai_documents')[0].body.fields.category.stringValue).toBe('rival_promo')
  })
})

describe('LINE: test-drive consent form (v1.0.2696)', () => {
  it('save → ticks today\'s drive; none → quick "ลงทดลองขับ"', async () => {
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    const pend = { mapValue: { fields: { customer: { mapValue: { fields: { name: S('วิภา สุขใจ'), phone: S('0812345678') } } }, td: { mapValue: { fields: { model: S('S07'), signed: { booleanValue: true } } } } } } }
    const docRow = ['D9', { code: S('td9zz'), category: S('testdrive_form'), title: S('ใบขอทดลองขับ'), status: S('read'), lineUserId: S('OWNER'), pending: pend }]
    const cust = [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), phone: S('0812345678'), assignedTo: S('บี') }]]
    mock({ ai_documents: [docRow], customers: cust, test_drives: [['T1', { customerId: S('C1'), date: S(today), time: S('14:00'), status: S('scheduled') }]] })
    let r = await send({ type: 'text', text: 'บันทึกเอกสาร td9zz' })
    expect(r.text, r.text).toContain('🚗 แนบใบขอทดลองขับในนัด')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/test_drives/T1'))).toBe(true)
    mock({ ai_documents: [docRow], customers: cust, test_drives: [] })
    r = await send({ type: 'text', text: 'บันทึกเอกสาร td9zz' })
    expect(r.text).toContain('ยังไม่มีนัดทดลองขับของ')
    expect(r.quick.find(q => q.label === '🚗 ลงทดลองขับ').text).toMatch(/^นัดทดลองขับ วิภา \d{2}\/\d{2}$/)
  })
})

describe('v1.0.2700 บันทึกเอกสาร CODE ของ <ชื่อ/เบอร์>', async () => {
  const { parseDocCmd, pickByQuery } = await import('./lineDoc.js')
  const cs = [
    { id: 'a', firstName: 'สมชาย', lastName: 'ใจดี', nickname: 'ต้น', phone: '0811111111', assignedTo: 'บี' },
    { id: 'b', firstName: 'สมชาย', lastName: 'รักดี', phone: '0822222222', assignedTo: 'บี' },
    { id: 'c', firstName: 'มานี', lastName: 'มีนา', phone: '0833333333', assignedTo: 'เอ' },
  ]
  it('parses', () => {
    expect(parseDocCmd('บันทึกเอกสาร ab3cd ของ คุณต้น')).toEqual({ act: 'save', code: 'ab3cd', pick: 0, custQ: 'ต้น' })
    expect(parseDocCmd('บันทึกเอกสาร ab3cd ให้ บี').to).toBe('บี')
  })
  it('picks', () => {
    expect(pickByQuery(cs, 'ต้น', 'บี').one.id).toBe('a')
    expect(pickByQuery(cs, 'สมชาย', 'บี').one).toBeNull()
    expect(pickByQuery(cs, 'สมชาย', 'บี').list.length).toBe(2)
    expect(pickByQuery(cs, '0822222222', 'บี').one.id).toBe('b')
    expect(pickByQuery(cs, 'มานี', 'บี').one.id).toBe('c') // ไม่ใช่ของตัวเอง แต่ทั้งร้านเจอคนเดียว
  })
})

describe('v1.0.2700 save with ของ <name> end-to-end', async () => {
  const { vi } = await import('vitest')
  const { lineDocCommand } = await import('./lineDoc.js')
  const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: 'customer_doc', title: 'สลิปเงินเดือน', summary: 's', pending: { customer: { name: 'สมชายย อ่านผิด', phone: '', docTypes: ['สลิปเงินเดือน'] } } }
  const custs = [{ id: 'a', firstName: 'สมชาย', lastName: 'ใจดี', nickname: 'ต้น', phone: '0811111111', assignedTo: 'เอ' }, { id: 'b', firstName: 'สมชาย', lastName: 'รักดี', phone: '0822222222', assignedTo: 'เอ' }]
  const deps = { runQuery: async (e, t, col) => col === 'ai_documents' ? [doc] : col === 'customers' ? custs : [], decode: x => x, today: '2026-12-22', now: '2026-12-22T00:00:00Z', who: { userId: 'U1', name: 'เอ', isOwner: false }, finDocsGot: async () => ({}) }
  it('one match → saved to that customer; many → pick list', async () => {
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (url, o) => { calls.push([String(url), o?.method, String(o?.body || '')]); return { ok: true, json: async () => ({ name: 'x/y/n1', fields: {} }) } }))
    let r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code: 'ab3cd', pick: 0, custQ: 'สมชาย' }, deps)
    expect(r.text).toContain('ตรงหลายคน'); expect(r.quick[1].text).toBe('บันทึกเอกสาร ab3cd ของ 0822222222')
    r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code: 'ab3cd', pick: 0, custQ: 'ต้น' }, deps)
    expect(r.text).toContain('บันทึกในแฟ้ม')
    expect(calls.some(([u, m, b]) => u.includes('customer_notes') && b.includes('"stringValue":"a"'))).toBe(true)
    vi.unstubAllGlobals()
  })
})

describe('v1.0.2701 LINE save: spouse doc does not overwrite customer data', async () => {
  const { vi } = await import('vitest')
  const { lineDocCommand } = await import('./lineDoc.js')
  const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: 'customer_doc', title: 'บัตรประชาชน', summary: 's', pending: { boundId: 'a', customer: { name: 'วิภา ใจดี', phone: '', docTypes: ['บัตรประชาชน'], birthDate: '1990-05-05', income: 40000 } } }
  const custs = [{ id: 'a', firstName: 'สมชาย', lastName: 'ใจดี', phone: '0811111111', assignedTo: 'เอ' }]
  it('no birthDate/income patch, no fin ticks, says whose doc', async () => {
    const calls = []; let ticked = 0
    vi.stubGlobal('fetch', vi.fn(async (url, o) => { calls.push([String(url), o?.method, String(o?.body || '')]); if (!o?.method) return { ok: false, status: 404, json: async () => ({}) }; return { ok: true, json: async () => ({ name: 'x/y/n1', fields: {} }) } }))
    const deps = { runQuery: async (e, t, col) => col === 'ai_documents' ? [doc] : col === 'customers' ? custs : [], decode: x => x, today: '2026-12-22', now: '2026-12-22T00:00:00Z', who: { userId: 'U1', name: 'เอ', isOwner: false }, finDocsGot: async () => { ticked++; return '✅ x' } }
    const r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code: 'ab3cd', pick: 0 }, deps)
    expect(r.text).toContain('👥 เอกสารนี้เป็นของ วิภา ใจดี')
    expect(calls.some(([u, m]) => u.includes('/customers/') && m === 'PATCH')).toBe(false)
    expect(ticked).toBe(0)
    vi.unstubAllGlobals()
  })
})

describe('v1.0.2703 ลบเอกสาร CODE', async () => {
  const { vi } = await import('vitest')
  const { parseDocCmd, lineDocCommand } = await import('./lineDoc.js')
  it('parse + delete own, lock others', async () => {
    expect(parseDocCmd('ลบเอกสาร AB3CD')).toEqual({ act: 'del', code: 'ab3cd' })
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (url, o) => { calls.push([String(url), o?.method, String(o?.body || '')]); return { ok: true, json: async () => ({}) } }))
    const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', title: 'บัตร', status: 'read' }
    const deps = who => ({ runQuery: async () => [doc], decode: x => x, today: '2026-12-22', now: '2026-12-22T00:00:00Z', who })
    let r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'del', code: 'ab3cd' }, deps({ userId: 'U2', name: 'บี', isOwner: false }))
    expect(r.text).toContain('🔒'); expect(calls.length).toBe(0)
    r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'del', code: 'ab3cd' }, deps({ userId: 'U1', name: 'เอ', isOwner: false }))
    expect(r.text).toContain('🗑 ลบเอกสาร "บัตร"'); expect(calls[0][1]).toBe('PATCH'); expect(calls[0][0]).toContain('deleted')
    vi.unstubAllGlobals()
  })
})

describe('v1.0.2710 LINE save customer doc, no finance app → missing list + button', async () => {
  const { vi } = await import('vitest')
  const { lineDocCommand } = await import('./lineDoc.js')
  const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: 'customer_doc', title: 'บัตรประชาชน', summary: 'สำเนาบัตรประชาชน', pending: { boundId: 'a', customer: { name: 'สมชาย ใจดี', phone: '', docTypes: ['บัตรประชาชน'] } } }
  const custs = [{ id: 'a', firstName: 'สมชาย', lastName: 'ใจดี', phone: '0811111111', assignedTo: 'เอ' }]
  it('says what is still missing', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url, o) => (!o?.method ? { ok: false, status: 404, json: async () => ({}) } : { ok: true, json: async () => ({ name: 'x/y/n1' }) })))
    const deps = { runQuery: async (e, t, col) => col === 'ai_documents' ? [doc] : col === 'customers' ? custs : [], decode: x => x, today: '2026-12-22', now: '2026-12-22T00:00:00Z', who: { userId: 'U1', name: 'เอ', isOwner: false }, finDocsGot: async () => '📄 ยังไม่มีใบยื่นไฟแนนซ์ของ สมชาย ใจดี ในแอปครับ' }
    const r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code: 'ab3cd', pick: 0 }, deps)
    expect(r.text).toContain('📥 จากเอกสารที่ส่งให้ AI อ่านเข้าแฟ้มแล้ว 1 ไฟล์: ✅ บัตรประชาชน')
    expect(r.text).toContain('⏳ ยังขาด')
    expect(r.quick.some(q => q.text === 'ยื่นไฟแนนซ์ สมชาย')).toBe(true)
    vi.unstubAllGlobals()
  })
})

describe('v1.0.2711 own sold car in LINE read reply', () => {
  it('shows own-car lines and hides trade-in line', async () => {
    const { docReadReply } = await import('./lineDoc.js')
    const res = { category: 'trade_in', title: 'เล่มทะเบียน', summary: '', keyPoints: [], programs: [], customer: { name: 'สมชาย ใจดี', phone: '', docTypes: ['เล่มทะเบียนรถ'] }, car: { brand: 'DEEPAL', model: 'S07', plate: '3ขข 789', province: 'นนทบุรี', own: { id: 'b1', bookingNo: 'BK-1', custName: 'สมชาย', model: 'S07', plate: '3ขข 789 นนทบุรี', whiteMissing: true } } }
    const out = docReadReply(res, { code: 'AB12', match: { sure: true, best: { id: 'c1', firstName: 'สมชาย', lastName: 'ใจดี' } } })
    expect(out.text).toMatch(/ร้านเราขายเอง/)
    expect(out.text).toMatch(/ข้อความแจ้งลูกค้า/)
    expect(out.text).not.toMatch(/🔄 รถเทิร์น:/)
    expect(out.text).not.toMatch(/รายการรถเทิร์น \(รอประเมิน\)/)
  })
})

describe('v1.0.2713 car photos → trade-in of customer named in command', async () => {
  const { vi } = await import('vitest')
  const { lineDocCommand, docReadReply } = await import('./lineDoc.js')
  const car = { brand: 'Honda', model: 'City', year: 2018, mileage: 98000, grade: 'B', photo: true, issues: ['รอยบุบประตูหลังซ้าย'] }
  const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: 'trade_in', title: 'รูปรถ', summary: 's', pending: { customer: null, car } }
  const custs = [{ id: 'a', firstName: 'สมชาย', lastName: 'ใจดี', nickname: 'ต้น', phone: '0811111111', assignedTo: 'เอ' }]
  it('read reply shows photo lines + how to file', () => {
    const r = docReadReply({ category: 'trade_in', title: 'รูปรถ', summary: '', keyPoints: [], programs: [], customer: null, car }, { code: 'ab3cd' })
    expect(r.text).toMatch(/AI ดูจากรูปรถ: Honda City 2018/); expect(r.text).toMatch(/ไมล์ 98,000/); expect(r.text).toMatch(/บันทึกเอกสาร ab3cd ของ/)
  })
  it('save ของ ต้น creates trade_ins with issues note', async () => {
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (url, o) => { calls.push([String(url), o?.method, String(o?.body || '')]); if (!o?.method) return { ok: false, status: 404, json: async () => ({}) }; return { ok: true, json: async () => ({ name: 'x/y/n1', fields: {} }) } }))
    const deps = { runQuery: async (e, t, col) => col === 'ai_documents' ? [doc] : col === 'customers' ? custs : [], decode: x => x, today: '2026-12-22', now: '2026-12-22T00:00:00Z', who: { userId: 'U1', name: 'เอ', isOwner: false }, finDocsGot: async () => ({}) }
    const r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code: 'ab3cd', pick: 0, custQ: 'ต้น' }, deps)
    expect(r.text).toContain('บันทึกในแฟ้ม')
    const ti = calls.find(([u, m]) => u.includes('trade_ins') && m === 'POST')
    expect(ti).toBeTruthy(); expect(ti[2]).toContain('รอยบุบประตูหลังซ้าย')
    vi.unstubAllGlobals()
  })
})

describe('v1.0.2729 LINE อัปเดตของแต่ง CODE', async () => {
  const { vi } = await import('vitest')
  const { parseDocCmd, lineDocCommand, docReadReply } = await import('./lineDoc.js')
  const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: 'accessory_list', title: 'ราคาของแต่ง', status: 'saved', pending: { accs: [{ name: 'ฟิล์มกรองแสง 4 ประตู', price: 8900, cat: 'protect' }, { name: 'ถาดท้าย', price: 2500, cat: 'comfort' }] } }
  it('parse + owner quick button in read reply', () => {
    expect(parseDocCmd('อัปเดตของแต่ง AB3CD')).toEqual({ act: 'acc', code: 'ab3cd' })
    const r = docReadReply({ category: 'accessory_list', title: 't', summary: '', keyPoints: [], programs: [], accs: doc.pending.accs }, { code: 'ab3cd', isOwner: true })
    expect(r.quick.some(q => q.text === 'อัปเดตของแต่ง ab3cd')).toBe(true)
  })
  it('owner updates master data + shop; seller locked', async () => {
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (url, o) => { calls.push([String(url), o?.method, String(o?.body || '')]); return { ok: true, json: async () => ({ name: 'x/y/new1', fields: {} }) } }))
    const rq = async (e, t, col) => col === 'ai_documents' ? [doc] : col === 'master_data' ? [{ id: 'md1', accessories: [{ id: 'A007', name: 'ฟิล์มกรองแสง 4 ประตู', price: 7800, priceByVehicle: {} }] }] : col === 'accessories' ? [{ id: 's1', name: 'ถาดท้าย', price: 2500 }] : []
    let r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'acc', code: 'ab3cd' }, { runQuery: rq, decode: x => x, today: '2026-12-22', now: '2026-12-22T00:00:00Z', who: { userId: 'U2', name: 'บี', isOwner: false } })
    expect(r.text).toContain('🔒')
    r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'acc', code: 'ab3cd' }, { runQuery: rq, decode: x => x, today: '2026-12-22', now: '2026-12-22T00:00:00Z', who: { userId: 'U1', name: 'เจ้าของ', isOwner: true } })
    expect(r.text).toMatch(/ใบเสนอราคา: เพิ่ม 1 · เปลี่ยนราคา 1 \/ ร้านของแต่ง: เพิ่ม 1 · เปลี่ยนราคา 0/)
    expect(calls.some(([u, m, b]) => u.includes('/master_data/md1') && m === 'PATCH' && b.includes('8900') && b.includes('ถาดท้าย'))).toBe(true)
    expect(calls.some(([u, m, b]) => u.includes('/accessories') && m === 'POST' && b.includes('ฟิล์มกรองแสง'))).toBe(true)
    expect(calls.some(([u, m, b]) => u.includes('/ai_documents/d1') && b.includes('accUpdates'))).toBe(true)
    vi.unstubAllGlobals()
  })
})

describe('locked PDF (v1.0.2764)', () => {
  it('docInput marks encrypted PDFs only', async () => {
    const e = t => new TextEncoder().encode(t)
    expect((await docInput({ kind: 'pdf', mime: 'application/pdf' }, e('%PDF << /Encrypt 5 0 R >>'))).locked).toBe(true)
    expect((await docInput({ kind: 'pdf', mime: 'application/pdf' }, e('%PDF << /Root 1 0 R >>'))).locked).toBeUndefined()
  })
})

describe('locked / empty Office files (v1.0.2765)', () => {
  it('docInput says why', async () => {
    const enc = Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, ...[...'EncryptedPackage'].flatMap(c => [c.charCodeAt(0), 0])])
    await expect(docInput({ kind: 'excel' }, enc)).rejects.toThrow('ล็อกรหัส')
    await expect(docInput({ kind: 'word' }, new Uint8Array(0))).rejects.toThrow('ไฟล์ว่างเปล่า')
  })
})

describe('พูดถึงเอกสารเมื่อกี้ ไม่ต้องรู้รหัส (v1.0.2913)', () => {
  it('parseLastDocCmd', () => {
    const p = parseLastDocCmd
    expect(p('เอกสารเมื่อกี้ของใคร')).toEqual({ act: 'who' })
    expect(p('สรุปเอกสารเมื่อกี้')).toEqual({ act: 'who' })
    expect(p('เอกสารเมื่อกี้ผิดคน')).toEqual({ act: 'wrong', sure: true })
    for (const t of ['เอกสารล่าสุดเป็นของมานะ', 'รูปเมื่อกี้เป็นของมานะ', 'ไฟล์เมื่อกี้ใส่ให้มานะ', 'บันทึกเอกสารเมื่อกี้ให้มานะ', 'บัตรนี้ของมานะครับ']) expect(p(t), t).toEqual({ act: 'to', q: 'มานะ', sure: true })
    for (const t of ['ใส่ให้มานะ', 'ของมานะ', 'เปลี่ยนเป็นของมานะ', 'เปลี่ยนเป็นมานะ']) expect(p(t), t).toEqual({ act: 'to', q: 'มานะ', sure: false })
    for (const t of ['ให้มานะโทรกลับ', 'ให้คะแนนวิภา 5', 'ของแถมมีอะไร', 'เอกสารล่าสุด', 'เอกสารของมานะ', 'ลบเอกสารเมื่อกี้', 'มานะ']) expect(p(t), t).toBeNull()
    for (const t of ['วันนี้มีเอกสารอะไรเข้ามาบ้าง', 'เอกสารที่ยังไม่รู้ว่าของใคร', 'เอกสารรอตรวจ']) expect(isRecentDocsQuestion(t), t).toBe(true)
  })
  const custs = [{ id: 'A', firstName: 'มานะ', phone: '0811111111', assignedTo: 'บี' }, { id: 'B', firstName: 'สมชาย', phone: '0822222222', assignedTo: 'บี', birthDate: '1990-01-02' }]
  const run = (docs, cmd, extra = {}) => lineLastDoc({ }, 't', cmd, { runQuery: async (e, t, col) => col === 'ai_documents' ? docs : col === 'customers' ? custs : [], now: '2026-12-24T03:00:00Z', today: '2026-12-24', decode: x => x, who: { userId: 'U', name: 'บี', isOwner: false }, ...extra })
  const doc = { id: 'D', code: 'ab3cd', lineUserId: 'U', category: 'customer_doc', title: 'บัตรประชาชน', createdAt: '2026-12-24T02:55:00Z' }
  it('คำสั้น ๆ ใช้เฉพาะเพิ่งส่งไฟล์ · ชื่อไม่ตรงใคร = ปล่อยให้คำสั่งอื่น', async () => {
    expect(await run([{ ...doc, status: 'saved', createdAt: '2026-12-23T02:55:00Z' }], { act: 'to', q: 'มานะ', sure: false })).toBeNull()
    expect(await run([{ ...doc, status: 'read', pending: { customer: {} } }], { act: 'to', q: 'แต่งรถ', sure: false })).toBeNull()
    expect((await run([], { act: 'who' })).text).toContain('ยังไม่มีเอกสาร')
    expect((await run([{ ...doc, lineUserId: 'X' }], { act: 'who' })).text).toContain('ยังไม่มีเอกสาร')
  })
  it('บันทึกแล้วผิดคน → ย้ายบันทึกไปแฟ้มใหม่ · มีข้อมูลเงิน/ใบจองตามไปแล้ว = ไม่ย้าย', async () => {
    const writes = []
    vi.stubGlobal('fetch', vi.fn(async (u, o = {}) => { if (o.method === 'PATCH') writes.push([String(u).split('/documents/')[1].split('?')[0], o.body]); return { ok: true, status: 200, json: async () => ({}), text: async () => '' } }))
    const to = { customerId: 'B', customerName: 'สมชาย', noteId: 'N1', programIds: [] }
    const r = await run([{ ...doc, status: 'saved', savedTo: to }], { act: 'to', q: 'มานะ', sure: true })
    expect(r.text).toContain('จากแฟ้ม สมชาย ไปแฟ้ม มานะ แล้ว')
    expect(writes.map(w => w[0])).toEqual(['customer_notes/N1', 'ai_documents/D'])
    writes.length = 0
    const no = await run([{ ...doc, status: 'saved', savedTo: { ...to, slip: { id: 'BK' } } }], { act: 'to', q: 'มานะ', sure: true })
    expect(no.text).toContain('ต้องยกเลิกก่อนย้าย')
    expect(writes).toEqual([])
  })
})

describe('LINE webhook: "ของวิภา" หลังส่งรูป (v1.0.2913)', () => {
  const pend = { category: S('customer_doc'), title: S('บัตรประชาชน'), code: S('ab3cd'), lineUserId: S('OWNER'), status: S('read'), createdAt: S(new Date().toISOString()), pending: { mapValue: { fields: { customer: { mapValue: { fields: { name: S('ชื่ออ่านไม่ชัด') } } } } } } }
  const custs = [['C1', { firstName: S('วิภา'), lastName: S('สุขใจ'), phone: S('0812345678'), assignedTo: S('บี') }]]
  it('บันทึกเข้าแฟ้มวิภาเลย', async () => {
    mock({ ai_documents: [["D1", pend]], customers: custs })
    const r = await send({ type: 'text', text: 'ของวิภา' })
    expect(r.text).toContain('บันทึกในแฟ้ม วิภา สุขใจ')
    expect(posted('customer_notes')).toHaveLength(1)
  })
  it('ไม่ได้ส่งไฟล์มา → ไม่แย่งคำสั่งอื่น', async () => {
    mock({ ai_documents: [], customers: custs })
    const r = await send({ type: 'text', text: 'ใส่ให้วิภา' })
    expect(r.text).not.toContain('เอกสารที่คุณส่ง')
  })
})
