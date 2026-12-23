import { describe, it, expect, vi, afterEach } from 'vitest'
import { changeBooking, changePlan } from './bookingChange.js'
import { linkPlan, linkMore, linkSellerNotices, linkNotices, linkDoneLines, linkCols } from './docLinks.js'
import { parseDocReply, docPending, catFromWords } from './docReader.js'
import { lineDocCommand } from '../../workers/lineDoc.js'
import { parseCarChange, carChangeText } from './carChange.js'
import { parseLamiCommand, runLamiCommand } from './lamiCommands.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const T = '2026-12-24', now = '2026-12-23T23:00:00.000Z'
const catalog = [
  { id: 1, brand: 'DEEPAL', model: 'S05', variant: 'BEV MAX', price: 899000 }, { id: 2, brand: 'DEEPAL', model: 'S05', variant: 'BEV PRO', price: 799000 },
  { id: 3, brand: 'DEEPAL', model: 'S07', variant: 'Pro', price: 1299000 },
]
const bk = { id: 'b1', bookingNo: 'BK-9', custName: 'สมศรี ทดสอบ', phone: '0812345678', brand: 'DEEPAL', model: 'S05', variant: 'BEV PRO', colorOut: 'ขาว', price: 799000, down: 199000, financeAmount: 600000, installments: 60, interestRate: 2, monthly: 11000, finStatus: 'ผ่าน', status: 'จอง', salesName: 'วิภา', deliveryDate: '2026-12-30' }
const ctx = { today: T, now, by: 'กอล์ฟ', byUid: 'u1', staff: [], bookings: [bk], catalog, existing: {} }
const read = (category, link) => parseDocReply(JSON.stringify({ category, title: 'เอกสาร', summary: 's', keyPoints: ['k'], link }))
afterEach(() => vi.unstubAllGlobals())

describe('v1.0.2943 ใบขอเปลี่ยนแปลงการจอง', () => {
  it('แก้สี + วันส่งมอบ ตรงใบ และกันซิงก์ Sheet ทับ', () => {
    const r = read('booking_change', { custName: 'นางสมศรี ทดสอบ', phone: '081 234 5678', color: 'สีดำ', deliveryDate: '15/01/2570', signed: true })
    const p = linkPlan(r, ctx)
    expect(p.updates).toEqual([expect.objectContaining({ col: 'bookings', id: 'b1', patch: { colorOut: 'สีดำ', deliveryDate: '2027-01-15', appEditedAt: now }, before: { colorOut: 'ขาว', deliveryDate: '2026-12-30', appEditedAt: null } })])
    expect(p.notes).toEqual(['📋 สมศรี ทดสอบ · BK-9 · เซลส์ วิภา', 'สี: ขาว → สีดำ', 'วันส่งมอบ: 30/12/2569 → 15/01/2570'])
    expect(linkDoneLines(r, p)[0]).toBe('🔁 แก้ใบจองให้แล้ว 1 ใบ')
    expect(linkMore(r, ctx).join()).toContain('ขาว → สีดำ')
    expect(linkSellerNotices(r, p, ctx)[0]).toMatchObject({ names: ['วิภา'], title: '🔁 แก้ใบจองของ สมศรี ทดสอบ แล้ว' })
    expect(linkCols(r)).toEqual([])
    // โยนซ้ำหลังแก้แล้ว = ไม่แก้ซ้ำ
    const again = linkPlan(r, { ...ctx, bookings: [{ ...bk, ...p.updates[0].patch }] })
    expect([again.updates.length, again.dups, again.items.length]).toEqual([0, 1, 0])
  })
  it('เปลี่ยนรุ่น: เตือนราคา ไฟแนนซ์ เลขถัง · มีราคาใหม่ = คิดยอดจัดใหม่', () => {
    const p = changePlan({ model: 'S07', variant: 'pro', signed: true }, { ...bk, vin: 'LVTDB123456789012' }, ctx)
    expect(p.patch).toMatchObject({ model: 'S07', variant: 'Pro' })
    expect(p.patch.price).toBeUndefined()
    expect(p.warn.join('|')).toMatch(/ราคาตั้งรุ่นใหม่ 1,299,000.*ไฟแนนซ์ผ่านแล้วแต่เปลี่ยนรุ่น.*789012/)
    const q = changePlan({ variant: 'MAX', price: 899000, signed: true }, bk, ctx)
    expect(q.patch).toMatchObject({ model: 'S05', variant: 'BEV MAX', price: 899000, financeAmount: 700000 })
    expect(q.patch.monthly).toBe(Math.round(700000 * 1.1 / 60))
    // รุ่นเดิมสะกดสั้นกว่า = ไม่ใช่การเปลี่ยน
    expect(changePlan({ model: 'DEEPAL S05', variant: 'pro', signed: true }, bk, ctx).patch).toEqual({})
  })
  it('วันที่ผ่านแล้วไม่แก้ · เปลี่ยนชื่อและไม่มีลายเซ็น = เตือน', () => {
    const p = changePlan({ deliveryDate: '2026-12-01', color: 'เทา', newName: 'สมชาย' }, bk, ctx)
    expect(p.patch).toEqual({ colorOut: 'เทา', appEditedAt: now })
    expect(p.warn.join('|')).toMatch(/ผ่านมาแล้ว.*เปลี่ยนชื่อผู้จองเป็น สมชาย.*ไม่เห็นลายเซ็น/)
  })
  it('ไม่แน่ใจว่าใบไหน = ไม่แก้', () => {
    const two = [bk, { ...bk, id: 'b2', bookingNo: 'BK-10', model: 'S07', variant: 'Pro' }]
    expect(changeBooking({ phone: '0812345678', color: 'ดำ' }, two).why).toContain('2 ใบ')
    expect(changeBooking({ phone: '0812345678', oldModel: 'S07' }, two).b.id).toBe('b2')
    expect(changeBooking({ bookingNo: 'bk9', phone: '0812345678' }, two).b.id).toBe('b1')
    // เลขใบจองอ่านผิดไปตรงของคนอื่น
    expect(changeBooking({ bookingNo: 'BK-9', custName: 'มานะ คนอื่น', phone: '0899999999' }, [bk]).why).toContain('ไม่พบใบจอง')
    // ใบจองไม่มีเบอร์ แต่ผูกแฟ้มลูกค้าไว้
    expect(changeBooking({ phone: '0812345678' }, [{ ...bk, phone: '', custName: 'สมศรี', customerId: 'c1' }], [{ id: 'c1', firstName: 'สมศรี', phone: '081-234-5678' }]).b.id).toBe('b1')
    expect(changeBooking({ phone: '0812345678' }, [{ ...bk, status: 'ส่งมอบแล้ว' }]).why).toContain('ไม่พบใบจอง')
    const r = read('booking_change', { custName: 'ใครไม่รู้ จัก', color: 'ดำ' })
    expect(linkPlan(r, ctx).blocked[0].why).toContain('ไม่พบใบจอง')
  })
  it('LINE: บันทึกแล้วแก้ใบจองจริง ยกเลิกคืนค่าเดิม', async () => {
    const res = read('booking_change', { custName: 'สมศรี ทดสอบ', phone: '0812345678', color: 'ดำ', signed: true }), patches = [], told = []
    const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: res.category, title: res.title, summary: 's', pending: docPending(res) }
    vi.stubGlobal('fetch', vi.fn(async (url, o) => { if (o?.method === 'PATCH') patches.push([String(url), JSON.parse(o.body).fields]); return { ok: !!o?.method, status: 404, json: async () => ({ name: 'x/y/n1' }) } }))
    const deps = { runQuery: async (e, t, col) => ({ ai_documents: [doc], bookings: [bk] })[col] || [], catalog: async () => catalog, decode: x => x, today: T, now, who: { userId: 'U1', name: 'เอ', isOwner: false }, tellSeller: async (n, x) => { told.push([n, x]); return true }, tellOwner: async () => true }
    const r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code: 'ab3cd', pick: 0 }, deps)
    const hit = patches.find(p => p[0].includes('/bookings/b1'))
    expect(hit[1].colorOut).toEqual({ stringValue: 'ดำ' })
    expect(hit[1].appEditedAt).toBeTruthy()
    expect(r.text).toContain('สี: ขาว → ดำ')
    expect(told[0][0]).toBe('วิภา')
  })
})

describe('v1.0.2943 ใบขออนุมัติส่วนลด', () => {
  it('เข้าคิวรออนุมัติ ราคาตั้งจากรายการรถ กดอนุมัติจากแจ้งเตือนได้', () => {
    const r = read('discount_form', { custName: 'มานะ ดี', phone: '0899999999', model: 'S05', variant: 'max', discount: '20,000', reason: 'เทียบร้านอื่น', approvedBy: 'ผจก.' })
    const p = linkPlan(r, ctx)
    expect(p.items[0]).toMatchObject({ col: 'price_negotiations', data: { customer: 'มานะ ดี', model: 'S05 BEV MAX', listPrice: 899000, offerPrice: 879000, discount: 20000, discPct: 2.2, status: 'pending', sales: 'กอล์ฟ', salesUid: 'u1' } })
    expect(p.items[0].data.reason).toContain('ผจก.')
    p.items[0].id = 'n1'
    expect(linkNotices(r, p, ctx)[0]).toMatchObject({ apprRef: 'price_negotiations/n1', roles: ['manager'] })
    const old = [{ id: 'n1', date: T, ...p.items[0].data }]
    expect(linkPlan(r, { ...ctx, existing: { price_negotiations: old } }).dups).toBe(1)
    expect(linkPlan(r, { ...ctx, existing: { price_negotiations: [{ ...old[0], status: 'rejected' }] } }).items).toHaveLength(1)
  })
  it('ไม่รู้ราคา หรือส่วนลดสูงผิดปกติ = ไม่ส่ง', () => {
    expect(linkPlan(read('discount_form', { custName: 'ก', model: 'S05', discount: 20000 }), ctx).blocked[0].why).toContain('ไม่รู้ราคาตั้ง')
    expect(linkPlan(read('discount_form', { custName: 'ก', model: 'S05', listPrice: 799000, discount: 400000 }), ctx).blocked[0].why).toContain('สูงผิดปกติ')
  })
  it('พิมพ์บอกชนิดเอกสารเอง', () => {
    expect(['ใบเปลี่ยนแปลงการจอง', 'เปลี่ยนสี', 'ขออนุมัติส่วนลด', 'ใบจอง'].map(catFromWords)).toEqual(['booking_change', 'booking_change', 'discount_form', 'booking_form'])
  })
})

describe('v1.0.2943 เปลี่ยนสี/รุ่นจากแชต', () => {
  it('ประโยคที่เซลส์พิมพ์', () => {
    for (const q of ['มาลีขอเปลี่ยนสีเป็นดำ', 'มาลีอยากเปลี่ยนเป็นสีดำ', 'ขอเปลี่ยนสีรถมาลีเป็นสีดำ', 'แก้สีใบจองมาลีเป็นดำ', 'เปลี่ยนสีรถของมาลีเป็นสีดำครับ']) expect(parseCarChange(q), q).toEqual({ q: 'มาลี', color: 'ดำ' })
    for (const q of ['มาลีเปลี่ยนเป็น S05 max', 'มาลีขอเปลี่ยนรุ่นเป็น S05 max', 'เปลี่ยนรุ่นมาลีเป็น S05 max', 'คุณมาลีเปลี่ยนใจเป็น S05 max']) expect(parseCarChange(q), q).toEqual({ q: 'มาลี', model: 'S05 max' })
    expect(parseCarChange('เปลี่ยนสี BK-1002 เป็น เทาเข้ม')).toEqual({ q: 'BK-1002', color: 'เทาเข้ม' })
    for (const q of ['มาลีเปลี่ยนสีได้ไหม', 'เปลี่ยนเซลส์มาลีเป็นบี', 'เปลี่ยนเบอร์มาลีเป็น 0812345678', 'แก้ชื่อมาลีเป็นมาลัย', 'ลูกค้าเปลี่ยนใจไม่เอาแล้ว', 'เปลี่ยนรถเป็น S05', 'มาลีเปลี่ยนใจแล้ว', 'เปลี่ยนมาลีเป็น hot']) expect(parseCarChange(q), q).toBeNull()
    expect(parseLineCommand('มาลีขอเปลี่ยนสีเป็นดำ')).toMatchObject({ type: 'carchange', q: 'มาลี', color: 'ดำ' })
    expect(parseLineCommand('ส่วนลดมาลีอนุมัติหรือยัง')).toMatchObject({ type: 'find', q: 'มาลี', ask: 'discreq' })
    expect(parseLineCommand('ส่วนลดที่ขอไปอนุมัติยัง').type).toBe('mydisc')
  })
  it('LAMI: มีใบจอง = แก้ใบจอง · ไม่มี = สีที่สนใจ', async () => {
    const c = { id: 'c1', firstName: 'มาลี', lastName: 'ใจดี', phone: '0812345678', bookingId: 'b1', stage: 'booking' }
    const [cmd] = parseLamiCommand('มาลีขอเปลี่ยนสีเป็นดำ', [c], T)
    expect(cmd).toMatchObject({ kind: 'bkcar', set: { color: 'ดำ' } })
    expect(parseLamiCommand('มาลีขอเปลี่ยนสีเป็นดำ', [{ ...c, bookingId: '' }], T)[0]).toMatchObject({ kind: 'pref', data: { interestedColor: 'ดำ' } })
    const saved = [], db = { listDocs: async () => [bk], updateDocData: async (...a) => { saved.push(a) } }
    expect(await runLamiCommand(cmd, { db })).toContain('สี: ขาว → ดำ')
    expect(saved).toEqual([['bookings', 'b1', { colorOut: 'ดำ' }]])
  })
  it('อยู่แล้ว = ไม่เขียนซ้ำ', () => expect(carChangeText({ color: 'ขาว' }, bk, ctx)).toMatchObject({ patch: {}, text: expect.stringContaining('อยู่แล้ว') }))
})
