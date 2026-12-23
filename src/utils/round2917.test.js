// (v1.0.2917) ถามเรื่องเอกสาร/สลิป/เลขถังของลูกค้าคนเดียว · เอกสารที่ยังไม่ผูกลูกค้า · บัตรหมดอายุ
import { describe, it, expect, vi, afterEach } from 'vitest'
import { PERSON_CATEGORIES, canLinkDoc } from './docReader.js'
import { lineDocCommand, parseDocCmd } from '../../workers/lineDoc.js'
import { bookingCar, quoteFitsCar, colorSaid, bookingLinkTail } from './quickBooking.js'
import { VEHICLES } from '../data/vehicleList.js'
import { parseLineCommand as lineCmd } from '../../workers/daily-report.js'
import { LINE_OPS } from '../../workers/lineOps.js'
import { custAsk, custAskLine } from './custAsk.js'
import { docAskSpec, docAskAnswer, idExpAnswer } from './docAsk.js'
import { parseLineCommand } from '../../workers/daily-report.js'
import { salesAlias } from './salesPhrase.js'

describe('v1.0.2917', () => {
  it.each([['ใบเสนอมานะล่าสุด', 'quote'], ['ส่งใบเสนอให้มานะหรือยัง', 'quote'], ['มานะเลขถังอะไร', 'vin'], ['ขอเลขตัวถังของมานะ', 'vin'], ['มานะส่งสลิปวันไหน', 'docs']])('%s', (q, topic) => expect(custAsk(q)).toEqual({ who: 'มานะ', topic }))
  it('เลขถัง', () => {
    expect(custAskLine('vin', { b: { vin: 'LV123', brand: 'DEEPAL', model: 'S07', status: 'รอส่งมอบ' } })).toContain('LV123')
    expect(custAskLine('vin', { b: { status: 'รอรถ' } })).toContain('ยังไม่ได้เลขตัวถัง (ตอนนี้ รอรถ)')
  })
  it('คำสั่ง', () => {
    expect(salesAlias('สลิปมานะอยู่ไหน')).toBe('มานะส่งสลิปวันไหน')
    expect(parseLineCommand('มานะส่งเอกสารครบหรือยัง')).toMatchObject({ type: 'findocsgot', q: 'มานะ' })
    for (const t of ['เปิดจองมานะ S05 สีดำ', 'ทำสัญญาจองมานะ']) expect(parseLineCommand(t)).toMatchObject({ type: 'withdrawlink', q: 'มานะ', open: true })
  })
  it('เอกสารที่ยังไม่ผูกลูกค้า', () => {
    const spec = docAskSpec('เอกสารที่ยังไม่ผูกลูกค้า')
    expect(spec).toEqual({ kind: 'docask', mode: 'unlinked' })
    expect(docAskSpec('สลิปที่ไม่รู้ของใคร')).toMatchObject({ mode: 'unlinked', cat: 'payment_slip' })
    const at = '2026-12-20T03:00:00Z', d = (x) => ({ status: 'saved', category: 'payment_slip', title: 'สลิป', createdAt: at, savedTo: {}, ...x })
    const docs = [d({ code: 'abcde' }), d({ savedTo: { customerId: 'c' } }), d({ category: 'campaign' }), d({ status: 'read' }), d({ createdAt: '2026-01-01T00:00:00Z' })]
    const r = docAskAnswer({ docs }, spec, { today: '2026-12-24', mine: () => true })
    expect(r.n).toBe(1); expect(r.text).toContain('abcde')
    expect(docAskAnswer({ docs }, spec, { today: '2026-12-24', mine: () => false }).n).toBe(0)
  })
  it('บัตรหมดอายุ', () => {
    for (const t of ['บัตรประชาชนใครหมดอายุ', 'ใครบัตรหมดอายุบ้าง', 'บัตรลูกค้าใกล้หมดอายุ']) expect(docAskSpec(t), t).toEqual({ kind: 'idexp' })
    const r = idExpAnswer([{ id: 'a', firstName: 'ก', idExpiry: '2026-12-01' }, { id: 'b', firstName: 'ข', idExpiry: '2027-01-10' }, { id: 'c', firstName: 'ค', idExpiry: '2028-01-10' }, { id: 'd', firstName: 'ง', idExpiry: '2026-12-01' }], { today: '2026-12-24', done: c => c.id === 'd' })
    expect(r.n).toBe(2); expect(r.text).toContain('⛔ หมดแล้ว 01/12/2569')
  })
})

describe('ผูกเอกสารที่บันทึกแล้วกับลูกค้า', () => {
  afterEach(() => vi.unstubAllGlobals())
  const doc = { id: 'd1', code: 'abcde', status: 'saved', category: 'payment_slip', title: 'สลิปโอน', summary: '5,000 บาท', lineUserId: 'U1', savedTo: {} }
  const custs = [{ id: 'c1', firstName: 'มานะ', lastName: 'ใจดี', phone: '0811111111', assignedTo: 'วิภา' }, { id: 'c2', firstName: 'สมศรี', assignedTo: 'บี' }]
  const run = async (q, d = doc) => {
    const w = []
    vi.stubGlobal('fetch', async (u, o = {}) => { w.push([o.method, u, o.body]); return { ok: true, status: 200, json: async () => ({ name: 'x/customer_notes/n1' }) } })
    const deps = { runQuery: async (_e, _t, c) => c === 'ai_documents' ? [d] : c === 'customers' ? custs : [], now: '2026-12-24T01:00:00Z', today: '2026-12-24', who: { userId: 'U1', name: 'วิภา', isOwner: false } }
    return { r: await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', parseDocCmd(`บันทึกเอกสาร abcde ของ ${q}`), deps), w }
  }
  it('ใส่แฟ้ม', async () => {
    const { r, w } = await run('มานะ')
    expect(r.text).toContain('ในแฟ้ม มานะ ใจดี แล้ว')
    expect(w.some(([m, u, b]) => m === 'POST' && u.endsWith('/customer_notes') && b.includes('5,000 บาท') && b.includes('c1'))).toBe(true)
    expect(w.some(([m, u, b]) => m === 'PATCH' && u.includes('/ai_documents/d1') && b.includes('c1'))).toBe(true)
  })
  it('ไม่พบชื่อ / มีเจ้าของแล้ว = ไม่เขียน', async () => {
    const a = await run('ปรีชา'); expect(a.r.text).toContain('ไม่พบลูกค้า'); expect(a.w).toHaveLength(0)
    const b = await run('มานะ', { ...doc, savedTo: { customerId: 'c9' } }); expect(b.r.text).toContain('บันทึกไปแล้ว'); expect(b.w).toHaveLength(0)
  })
  it('ชุดประเภทตรงกัน + เซลส์เห็นเฉพาะลูกค้าตัวเอง', () => {
    for (const category of PERSON_CATEGORIES) {
      expect(canLinkDoc({ ...doc, category }), category).toBe(true)
      expect(docAskAnswer({ docs: [{ ...doc, category, createdAt: '2026-12-20T03:00:00Z' }] }, { mode: 'unlinked' }, { today: '2026-12-24', mine: () => true }).n, category).toBe(1)
    }
    expect(canLinkDoc({ ...doc, category: 'campaign' })).toBe(false)
    expect(LINE_OPS.idexp.cols.customers).toBe('assignedTo')
  })
})

describe('จองด่วนใช้รุ่น/สีที่พิมพ์มา', () => {
  it('รุ่นย่อย → ราคาตั้ง · ไม่บอกรุ่นย่อย → ตัวเลือก', () => {
    const v = VEHICLES.find(x => x.id === 'DPL-S05B3')
    expect(bookingCar('S05 max', VEHICLES)).toMatchObject({ model: 'S05', variant: 'BEV MAX', price: v.price })
    const a = bookingCar('DEEPAL S05', VEHICLES)
    expect(a.price).toBe(0); expect(a.options.length).toBeGreaterThan(3)
    for (const o of a.options) expect(bookingCar(o.label, VEHICLES), o.label).toMatchObject({ variant: o.variant, price: o.price })
    expect(bookingCar('', VEHICLES)).toBe(null)
    for (const x of VEHICLES.filter(x => x.price > 0 && /deepal|aion|omoda|jaecoo/i.test(x.brand))) expect(bookingCar(`${x.brand} ${x.model}`, VEHICLES), x.id).toBeTruthy()
  })
  it('ใบเสนอคนละรุ่นไม่ทับ', () => {
    expect(quoteFitsCar('Deepal S07 (2026) New Standard', 'S05', VEHICLES)).toBe(false)
    expect(quoteFitsCar('Deepal S05 BEV MAX', 'S05', VEHICLES)).toBe(true)
    expect(quoteFitsCar('Deepal S05 BEV LITE', 'S05 max', VEHICLES)).toBe(false)
    expect(quoteFitsCar('Deepal S05 BEV LITE', '', VEHICLES)).toBe(true)
  })
  it('ลิงก์', () => {
    expect(colorSaid('จอง S05 สีน้ำเงินเข้ม')).toBe('น้ำเงินเข้ม')
    for (const q of ['เปิดจองมานะ S05 สีดำ', 'จองให้มานะ S05 สีดำ', 'ทำใบจองมานะ รุ่น S05 สีดำ'])
      expect(lineCmd(q), q).toMatchObject({ type: 'withdrawlink', q: 'มานะ', open: true, tail: bookingLinkTail('S05 สีดำ') })
    expect(lineCmd('ทำใบจองมานะ')).toEqual({ type: 'withdrawlink', q: 'มานะ', open: true })
  })
})
