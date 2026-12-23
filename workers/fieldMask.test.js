// (v1.0.2776) ยิงทุกคำสั่ง LINE ที่มีในเทสต์/คู่มือ 2 รอบ (Firestore ส่งเฉพาะช่องที่ขอ / ส่งครบ) แล้วเทียบคำตอบ
import { it, expect, vi } from 'vitest'
import { generateKeyPairSync, createHmac } from 'node:crypto'
import fs from 'node:fs'
vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T03:00:00Z') })
globalThis.__FIXBASE = '2026-12-22'
await import('../tools/layout-sweep/fix.js')
const { default: worker } = await import('./daily-report.js')
const F = structuredClone(globalThis.__FIX)
const names = ['วิภา', 'สมชาย', 'เอ', 'นิด', 'สมศรี', 'มานะ', 'ก้อง', 'ฝน']
F.customers.forEach((c, k) => Object.assign(c, { firstName: names[k % 8] + (k < 8 ? '' : k), lastName: 'ทดสอบ' + k, nickname: 'น้อง' + k, occupation: 'พนักงานบริษัทเอกชน', monthlyIncome: 30000, birthDate: '1990-12-2' + (k % 9), lineUserId: k % 3 ? '' : 'U' + k, lastContactAt: '2026-12-1' + k % 10, interestedVariant: 'Max', note: 'โน้ต', channel: 'fb', district: 'x', province: 'นนทบุรี', hotAt: '2026-12-20', nextAction: 'โทร', isLost: k % 9 === 8, lostReason: k % 9 === 8 ? 'ราคา' : '', lostAt: k % 9 === 8 ? '2026-12-1' + k % 10 : '', reEnquiredAt: k % 6 ? '' : '2026-12-21T03:00:00Z', reEnquiredModel: 'S05', bookingId: k % 4 > 1 ? 'b' + k : '', deliveryDate: k % 4 === 3 ? '2026-12-0' + (k % 9 + 1) : '', autoLead: k % 5 === 0, firstContactAt: k % 7 ? '2026-12-20T05:00:00Z' : '', tradeIn: 'Honda City', wantBy: '2026-12-30', visitWish: '', utmSource: 'fb', utmCampaign: 'camp', eventId: 'e1', eventName: 'บูธ', referralCode: k % 11 ? '' : 'REF1', referredBy: 'วิภา', lineOptOut: k % 13 === 0, marketingConsent: true, vip: k % 10 === 0, updatedAt: '2026-12-1' + k % 10 + 'T03:00:00Z', stageChangedAt: '2026-12-1' + k % 9, idExpiry: k % 8 ? '' : '2026-12-01', email: 'a@b', address: 'ที่อยู่', decisionMaker: 'ภรรยา', licenseExpiry: k % 6 ? '' : '2026-12-10' }))
F.bookings.forEach((b, k) => Object.assign(b, { custName: `${names[k % 8]} ทดสอบ${k}`, phone: F.customers[k % 40].phone, customerId: 'cu' + k % 40, colorOut: ['ขาว', 'ดำ'][k % 2], colorIn: 'เทา', variant: 'Max', vin: k % 4 ? 'LVIN' + (1e9 + k) : '', price: 1000000 + k * 1000, bookingDeposit: 5000, down: 200000, financeCo: 'TTB', finStatus: ['ผ่าน', 'รอผล', ''][k % 3], submitDate: '2026-12-1' + k % 10, approveDate: k % 2 ? '2026-12-15' : '', whitePlate: k % 5 ? '' : 'กก ' + k, redPlate: 'ก-' + k, com70: 10000, comFinance: 5000, totalIncome: 15000, margin: 30000, campaign: 'แคมเปญ', source: 'Facebook', cancelDate: b.status === 'ถอนจอง' ? '2026-12-10' : '', cancelReason: b.status === 'ถอนจอง' ? 'ราคา' : '', cancelCategory: 'price', cancelCompetitor: 'BYD', deliveryPlace: 'บ้าน', deliveryTime: '10:00', actualDeliveryDate: b.status === 'ส่งมอบแล้ว' ? b.cutDate : '', allocateDate: '2026-12-05', installments: 60, financeAmount: 800000, monthly: 15000, interestRate: 2.5, insuranceCo: 'วิริยะ', notes: 'n', paymentVerifyStatus: k % 7 ? '' : 'รอการเงินยืนยัน', paymentVerifyRequestedAt: '2026-12-20', sale: { discount: 20000, items: [{ name: 'ฟิล์ม', giftValue: 5000, salePrice: 1000, cost: 500 }] }, createdAt: b.bookingDate + 'T03:00:00Z', rated: k % 4 ? null : 5, wantBy: '2026-12-30', deliveryWish: { date: '2026-12-28' }, stepDates: {}, year: 2026, companyId: 'c1', address: 'ที่อยู่', campaignIds: [], accessoryAmount: 1000, insuranceAmount: 2000, refundStatus: b.status === 'ถอนจอง' ? 'รอคืน' : '' }))
F.vehicles.forEach((v, k) => Object.assign(v, { variant: 'Max', cost: 900000, location: 'โชว์รูม', eta: '2026-12-29', bookingId: k % 4 === 2 ? 'b' + k : '' }))
F.quotations.forEach((q, k) => Object.assign(q, { customerName: F.customers[k + 1].firstName, phone: F.customers[k + 1].phone, discount: 20000, variant: 'Pro', color: 'ขาว', accessories: [{ name: 'ฟิล์ม', price: 5000, free: true }] }))
F.followups.forEach((f, k) => Object.assign(f, { customerName: F.customers[k].firstName + ' ' + F.customers[k].lastName, vehicleModel: 'S07', type: 'call', purpose: ['ติดตาม', 'ใบเสนอราคา', 'ส่งของค้าง', 'ไฟแนนซ์'][k % 4], time: '14:00', result: '', attempts: k % 3, quotationId: k % 4 === 1 ? 'q1' : '', createdAt: '2026-12-1' + k % 10, noAnswerCount: k % 3 }))
F.test_drives.forEach((t, k) => Object.assign(t, { customerName: F.customers[k].firstName + ' ' + F.customers[k].lastName, result: k < 3 ? 'ชอบ' : '', feedback: 'ดี', score: 5, licenseExpiry: '2026-12-01', custConfirmedAt: k === 5 ? '2026-12-20T03:00:00Z' : '', variant: 'Max' }))
F.appointments.forEach((t, k) => Object.assign(t, { custName: F.customers[k + 6].firstName + ' ' + F.customers[k + 6].lastName, bring: 'บัตร', note: 'โน้ต' }))
F.quotations.push(...F.customers.slice(4, 24).map((c, k) => ({ ...F.quotations[k % 3], id: 'qq' + k, customerId: c.id, customerName: c.firstName + ' ' + c.lastName, phone: c.phone, salesperson: c.assignedTo, createdDate: '2026-12-' + String(1 + k).padStart(2, '0'), sentDate: '2026-12-' + String(1 + k).padStart(2, '0'), validUntil: '2026-12-' + String(12 + k % 18).padStart(2, '0'), promoUntil: k % 3 ? '2026-12-24' : '', status: ['sent', 'accepted', 'rejected', 'sent', 'draft'][k % 5], rejectReason: k % 5 === 2 ? 'price' : '', shareToken: 'T' + k, shareViews: k, shareLastViewAt: '2026-12-21T03:00:00Z', shareReply: k % 6 ? null : { type: 'book', at: '2026-12-21T03:00:00Z' }, bookingId: '', discount: k * 5000, financeCo: 'TTB', createdAt: '2026-12-0' + (k % 9 + 1) + 'T03:00:00Z' })))
F.finance_applications.push(...F.customers.slice(10, 22).map((c, k) => ({ ...F.finance_applications[k % 4], id: 'fx' + k, customerId: c.id, custName: c.firstName + ' ' + c.lastName, phone: c.phone, salesperson: c.assignedTo, submittedDate: '2026-12-' + String(1 + k).padStart(2, '0'), approvedDate: k % 4 === 2 ? '2026-12-15' : '', approvedAmount: 800000, note: 'ขอสลิปเพิ่ม', bookingId: k % 2 ? 'b' + (k + 10) : '', createdAt: '2026-12-0' + (k % 9 + 1) })))
F.finance_applications.forEach((q, k) => k < 4 && Object.assign(q, { customerId: 'cu' + k, custName: F.customers[k].firstName + ' ' + F.customers[k].lastName, phone: F.customers[k].phone, salesperson: F.customers[k].assignedTo, submittedDate: '2026-12-1' + k }))
const enc = v => v == null ? { nullValue: null } : typeof v === 'string' ? { stringValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === 'boolean' ? { booleanValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, enc(x)])) } }
const encDoc = o => Object.fromEntries(Object.entries(o).filter(([k, v]) => k !== 'id' && v !== undefined).map(([k, v]) => [k, enc(v)]))
const DB = Object.fromEntries(Object.entries(F).map(([c, rows]) => [c, rows.map(r => [r.id, encDoc(r)])]))
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const SECRET = 's'
const env = { FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_SECRET: SECRET, LINE_CHANNEL_ACCESS_TOKEN: 'lt', ALLOWED_ORIGIN: 'https://app.test', LINE_TARGET_ID: 'OWNER', FIRESTORE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'sa@test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }) }
let out, masks, useMask
const pick = (f, paths) => { const o = {}; for (const p of paths) { const [a, b] = p.split('.'); if (!(a in f)) continue; if (!b) o[a] = f[a]; else if (f[a].mapValue?.fields?.[b]) { o[a] ||= { mapValue: { fields: {} } }; o[a].mapValue.fields[b] = f[a].mapValue.fields[b] } } return o }
vi.stubGlobal('fetch', async (url, opt = {}) => {
  const u = String(url), body = opt.body && typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
  const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
  if (u.includes('oauth2')) return ok({ access_token: 'tok', expires_in: 3600 })
  if (u.includes('api.line.me/v2/bot/message')) { out.push(body.messages.map(m => m.text || JSON.stringify(m)).join('\n')); return ok({}) }
  if (u.includes('api.telegram')) { out.push('TG ' + body?.text); return ok({ ok: true }) }
  if (u.includes('api.line.me')) return ok({ totalUsage: 0, value: 1000 })
  if (u.endsWith(':runQuery')) {
    const q = body.structuredQuery, col = q.from[0].collectionId, sel = useMask && q.select?.fields.map(x => x.fieldPath)
    if (q.select) masks.add(col + ':' + q.select.fields.length)
    let rows = DB[col] || []
    const w = q.where?.fieldFilter; if (w) rows = rows.filter(([, f]) => pick(f, [w.field.fieldPath])[w.field.fieldPath.split('.')[0]]?.stringValue === w.value.stringValue)
    if (q.startAt) rows = []
    return ok(rows.map(([id, f]) => ({ document: { name: `projects/p/databases/(default)/documents/${col}/${id}`, fields: sel ? pick(f, sel) : f } })))
  }
  const k = u.split('/documents/')[1]?.split('?')[0]
  if (k && (!opt.method || opt.method === 'GET')) { const [c, id] = k.split('/'); if (c === 'line_sales_targets' && id === 'SELLER') return ok({ name: 'x/' + k, fields: { name: enc('วิภา') } }); const hit = (DB[c] || []).find(r => r[0] === id); if (hit) return ok({ name: 'x/' + k, fields: hit[1] }) }
  if (opt.method === 'PATCH' || opt.method === 'POST' || u.endsWith(':commit')) { if (body && !/line_|system_|logs?\b/.test(u)) out.push('W ' + u.split('/documents')[1].replace(/=[0-9a-f]{20}/, '=ID') + ' ' + JSON.stringify(body).replace(/"\d{4}-\d\d-\d\dT[^"]*"/g, '"T"').replace(/[A-Za-z0-9_-]{20,}/g, 'R').replace(/"[A-Z0-9]{4,6}"/g, '"C"')); return ok({ name: 'x/new' }) }
  return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
})
async function say(text, userId) {
  const raw = JSON.stringify({ events: [{ type: 'message', replyToken: 'r', source: { type: 'user', userId }, message: { type: 'text', text } }] })
  out = []
  await worker.fetch(new Request('https://w.test/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': createHmac('sha256', SECRET).update(raw).digest('base64'), 'Content-Type': 'application/json' }, body: raw }), env)
  return out.join('\n#\n')
}
async function cron(c) { out = []; const ps = []; await worker.scheduled({ cron: c, scheduledTime: Date.now() }, env, { waitUntil: p => ps.push(p) }); await Promise.all(ps); return out.join('\n#\n') }
const cmds = new Set()
for (const f of fs.readdirSync('workers').filter(f => f.endsWith('.test.js') && f !== 'fieldMask.test.js')) for (const m of fs.readFileSync('workers/' + f, 'utf8').matchAll(/(?:say|ask|send|reply|msg)\(\s*'([^'\n]{2,90})'/g)) cmds.add(m[1])
for (const m of fs.readFileSync('workers/daily-report.js', 'utf8').matchAll(/"([^"\n]{3,60})"/g)) if (/[ก-๙]/.test(m[1])) cmds.add(m[1])
// (v1.0.2867) ประโยคพูดของเซลส์
for (const c of ['วิภาจองสีอะไร', 'วิภารับรถวันไหน', 'วิภาดาวน์เท่าไหร่', 'วิภาได้ของแถมอะไรบ้าง', 'วิภาได้ส่วนลดเท่าไหร่', 'ใครเป็นเซลส์ของวิภา', 'ป้ายวิภามายัง', 'ประกันวิภาหมดเมื่อไหร่', 'วิภาเกิดวันไหน', 'ใบเสนอราคาวิภาอยู่ไหน', 'วิภาเซ็นสัญญาแล้ว', 'PO วิภามาแล้ว', 'สมชายเซ็นสัญญาแล้วเมื่อวาน', 'วันนี้มีลูกค้าใหม่กี่คน', 'ขอเลขบัญชีบริษัท', 'จองวันนี้ได้รถเมื่อไหร่', 'วิภายกเลิกจอง', 'S07 มีรถพร้อมส่งไหม', 'วิภาบอกว่าแพงไป ตอบยังไงดี']) cmds.add(c)
it('LINE ทุกคำสั่ง + รายงาน 09:00/18:00: ขอเฉพาะช่อง = ขอครบทุกช่อง', async () => {
  const rnd = Math.random; Math.random = () => 0.42
  const nz = s => s.replace(/(อนุมัติ|ยกเลิก) [0-9a-f]{5}\b/g, '$1 X').replace(/[0-9a-f]{20}/g, 'ID').replace(/\?t=\w+/g, 't')
  const diffs = [], odd = [], ownerSilent = []; masks = new Set(); let n = 0, same = 0, empty = 0
  const cmp = async (label, fn) => { useMask = true; let a, b; try { a = await fn() } catch (e) { a = 'ERR ' + e.message } useMask = false; try { b = await fn() } catch (e) { b = 'ERR ' + e.message } n++; if (!b) { empty++; if (label.startsWith('OWNER ')) ownerSilent.push(label.slice(6)) } if (/undefined|\bNaN\b|\[object|Invalid Date/.test(a.replace(/^W .*$/gm, ''))) odd.push(label + ' | ' + a.split('\n').find(x => /undefined|NaN|\[object|Invalid Date/.test(x))); a = nz(a); b = nz(b); if (a !== b) diffs.push([label, a, b]); else same++ }
  for (const c of ['MORNING_CRON', 'REPORT_CRON', 'EVENING_CRON', 'WEEKLY_CRON', 'SEND_CRON']) { const m = fs.readFileSync('workers/daily-report.js', 'utf8').match(new RegExp(`${c} = '([^']+)'`)); if (m) await cmp('cron ' + c, () => cron(m[1])) }
  for (const c of cmds) for (const u of ['OWNER', 'SELLER']) await cmp(u + ' ' + c, () => say(c, u))
  Math.random = rnd
  expect(n).toBeGreaterThan(900)
  // คำตอบเมื่อขอเฉพาะช่อง (select) ต้องเท่ากับตอนได้ครบทุกช่อง — ต่างกัน = ลืมขอช่องที่ใช้คิด (ตัวเลข/ลำดับผิดเงียบๆ)
  expect(diffs.map(([l, x, y]) => { const A = x.split('\n'), B = y.split('\n'), k = B.findIndex((z, j) => z !== A[j]); return `${l} | ได้: ${A[k] || ''} | ควรเป็น: ${B[k] || ''}` })).toEqual([])
  expect(odd).toEqual([])
  // (v1.0.2874) เจ้าของพิมพ์คำสั่งที่ระบบรู้จัก ต้องได้คำตอบเสมอ
  expect(ownerSilent).toEqual([])
}, 120000)
