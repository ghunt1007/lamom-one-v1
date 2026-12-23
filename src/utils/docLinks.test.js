// (v1.0.2902) 🔗 เอกสารงานอื่นๆ → หน้าที่ใช้จริง
import { describe, it, expect } from 'vitest'
import { DOC_LINKS, LINK_CATEGORIES, linkPlan, linkLines, linkDoneLines, linkAllowed, linkHistorySafe, linkCopy, linkPage, linkSaveLabel, findStaff, cleanLinks, linkNext, linkMore, linkSellerNotices } from './docLinks.js'
import { parseDocReply, defaultSavePlan, docReaderPrompt, docPending, resultFromHistory, DOC_CATEGORIES, NO_KB_CATEGORIES, catFromWords } from './docReader.js'
import { LINK_SAMPLES as SAMPLES } from './docLinks.samples.js'
import { historySafe } from './commissionDoc.js'

const T = '2026-12-24', now = '2026-12-23T18:00:00.000Z'
const staff = [{ id: 's1', firstName: 'สมชาย', lastName: 'ใจดี', nickname: 'บี' }, { id: 's2', firstName: 'วิภา', lastName: 'สุขใจ' }]
const ctx = { today: T, now, by: 'กอล์ฟ', byUid: 'u1', staff, vehicles: [{ id: 'v1', vin: 'LVTDB123456789012', model: 'S07', location: 'โชว์รูม' }, { id: 'v2', vin: 'LVTDB000000654321', model: 'S05', location: 'ลานหลัง A' }] }
const read = (category, link, more = {}) => parseDocReply(JSON.stringify({ category, title: 'เอกสาร', summary: 's', keyPoints: ['k'], link, ...more }))

describe('docLinks', () => {
  it('every kind: AI answer → rows → save plan → page data', () => {
    expect(Object.keys(SAMPLES).sort()).toEqual([...LINK_CATEGORIES].sort())
    for (const [k, link] of Object.entries(SAMPLES)) {
      const r = read(k, link)
      expect(r.category, k).toBe(k)
      expect(r.links.length, k).toBeGreaterThan(0)
      expect(defaultSavePlan(r).links, k).toBe(true)
      const p = linkPlan(r, ctx)
      expect(p.items.length + (DOC_LINKS[k].missing ? p.blocked.length : 0), k).toBeGreaterThan(0)
      for (const x of p.items) for (const [f, v] of Object.entries(x.data)) expect(v, `${k}.${f}`).not.toBeUndefined()
      expect(linkLines(r).join('\n'), k).not.toMatch(/undefined|null|NaN|\[object/)
      expect(linkPage(r)).toMatch(/^\//)
      expect(linkSaveLabel(r)).not.toMatch(/undefined/)
      // โยนใบเดิมอีกครั้ง → ไม่เพิ่มซ้ำ
      const existing = {}; for (const x of p.items) (existing[x.col] = existing[x.col] || []).push({ id: 'x', ...x.data })
      const again = linkPlan(r, { ...ctx, existing })
      expect(again.items.length, `${k} dup`).toBe(0)
      expect(again.tasks.length, `${k} dup tasks`).toBe(0)
      if (!DOC_LINKS[k].missing) expect(linkDoneLines(r, again).join(' ')).toContain('ไม่เพิ่มซ้ำ')
      expect(docReaderPrompt()).toContain(`"${k}"`)
    }
  })
  it('fleet: company deal + quote task · government tender goes to bidding', () => {
    const p = linkPlan(read('fleet_request', SAMPLES.fleet_request), ctx)
    expect(p.items[0]).toMatchObject({ col: 'fleet_deals', data: { units: 5, unitPrice: 900000, status: 'prospect', phone: '021234567' } })
    expect(p.tasks[0]).toMatchObject({ dueDate: '2026-12-30', assignedTo: 'กอล์ฟ' })
    const g = linkPlan(read('fleet_request', { ...SAMPLES.fleet_request, kind: 'gov', project: 'จัดซื้อรถตรวจการณ์' }), ctx)
    expect(g.items[0]).toMatchObject({ col: 'gov_bids', data: { budget: 4500000, deadline: '2026-12-30', status: 'watching' } })
    expect(g.items[0].data.docs).toHaveLength(6)
  })
  it('meeting: actions become tasks for the right person (nickname)', () => {
    const p = linkPlan(read('meeting_notes', { ...SAMPLES.meeting_notes, actions: [{ what: 'ก', who: 'บี', due: '2026-12-26' }, { what: 'ข', who: 'วิภา' }, { what: 'ค' }] }), ctx)
    expect(p.tasks.map(x => [x.assignedTo, x.dueDate])).toEqual([['สมชาย ใจดี', '2026-12-26'], ['วิภา สุขใจ', '2026-12-27'], ['กอล์ฟ', '2026-12-27']])
    expect(p.items[0].data).toMatchObject({ status: 'completed', attendees: ['สมชาย', 'วิภา'] })
  })
  it('recall: only our sold cars whose VIN is listed', () => {
    const bookings = [{ vin: 'LVTDB123456789012', custName: 'เอ', phone: '081' }, { vin: 'LVTDB0000X1234567', custName: 'บี' }, { vin: 'LVTDB999999999999', custName: 'ซี' }, { vin: 'LVTDB123456789012', custName: 'ลบ', deleted: true }]
    const p = linkPlan(read('recall_notice', SAMPLES.recall_notice), { ...ctx, bookings })
    expect(p.items[0].kids.map(k => k.data.owner)).toEqual(['เอ', 'บี'])
    expect(p.items[0].data.total).toBe(2)
  })
  it('leave: medical reason is never kept, unknown staff is blocked, overlap is a duplicate', () => {
    const r = read('leave_form', SAMPLES.leave_form)
    const p = linkPlan(r, ctx)
    expect(p.items[0].data).toMatchObject({ staff: 'สมชาย ใจดี', days: 2, status: 'pending', reason: 'ลาป่วย (มีใบรับรองแพทย์)' })
    expect(JSON.stringify(p)).not.toContain('ไข้หวัด')
    expect(linkPlan(r, { ...ctx, staff: [] }).blocked[0].why).toContain('ไม่พบพนักงาน')
    expect(linkPlan(r, { ...ctx, existing: { leave_requests: [{ staff: 'สมชาย ใจดี', from: '2026-12-26', to: '2026-12-26', status: 'approved' }] } }).dups).toBe(1)
  })
  it('bank rows: account number masked, two equal transfers the same day stay two', () => {
    const r = read('bank_statement', [{ date: T, desc: 'รับโอน', in: 5000 }, { date: T, desc: 'รับโอน', in: 5000 }, { date: T, desc: 'โอน 1234567890', out: 100 }])
    expect(r.links[2]).toMatchObject({ amount: -100, desc: 'โอน xxxxxx7890' })
    expect(linkPlan(r, { ...ctx, existing: { bank_transactions: [{ date: T, amount: 5000, desc: 'รับโอน' }] } }).items).toHaveLength(2)
  })
  it('secret kinds leave nothing in history or pending; roles follow the rules', () => {
    const r = historySafe(read('leave_form', SAMPLES.leave_form))
    expect(JSON.stringify(r)).not.toMatch(/สมชาย|ไข้/)
    expect(docPending(r)).toEqual({})
    expect(linkHistorySafe({ category: 'event_plan', summary: 'x' }).summary).toBe('x')
    expect(linkAllowed('resume', 'sales')).toBe(false)
    expect(linkAllowed('resume', 'sales', ['hr'])).toBe(true)
    expect(linkAllowed('bank_statement', 'finance')).toBe(true)
    expect(linkAllowed('resume', 'finance')).toBe(false)
    expect(linkAllowed('event_plan', 'sales')).toBe(true)
  })
  it('review: draft reply to copy, low stars → task today', () => {
    const r = read('review_capture', SAMPLES.review_capture)
    expect(linkCopy(r).text).toBe('ขออภัยครับ')
    expect(linkPlan(r, ctx).tasks[0].dueDate).toBe(T)
    expect(linkCopy(read('review_capture', [{ author: 'A', rating: 5, text: 'ดี' }]))).toBeNull()
  })
  it('missing pieces: no expiry / no date is blocked, empty answer saves nothing', () => {
    expect(linkPlan(read('license_doc', { name: 'ใบอนุญาต' }), ctx).blocked).toHaveLength(1)
    expect(linkPlan(read('service_doc', { custName: 'ก' }), ctx).blocked).toHaveLength(1)
    for (const k of LINK_CATEGORIES) for (const bad of [null, '', 'x', [], [null], {}, [{}], 5]) {
      const l = cleanLinks(k, bad)
      expect(Array.isArray(l), k).toBe(true); expect(l, k).toHaveLength(0)
    }
    expect(defaultSavePlan(read('event_plan', null)).links).toBe(false)
  })
  it('history round trip and labels', () => {
    const r = read('vendor_bill', SAMPLES.vendor_bill)
    expect(resultFromHistory({ category: r.category, title: r.title, pending: docPending(r) }).links).toEqual(r.links)
    const labels = Object.values(DOC_CATEGORIES).map(c => c.label)
    expect(new Set(labels).size).toBe(labels.length)
    expect(NO_KB_CATEGORIES).toContain('fleet_request'); expect(NO_KB_CATEGORIES).not.toContain('meeting_notes')
    expect([catFromWords('บิลรอจ่าย'), catFromWords('ใบเสร็จ'), catFromWords('ประชุม'), catFromWords('สัญญาเช่าซื้อ'), catFromWords('ใบเสนอราคา'), catFromWords('ใบจอง')]).toEqual(['vendor_bill', 'receipt', 'meeting_notes', 'finance_result', 'own_quote', 'booking_form'])
  })
  it('findStaff: two people with the same first name → not guessed', () => {
    expect(findStaff('สมชาย', [...staff, { id: 's3', firstName: 'สมชาย', lastName: 'รักไทย' }])).toBeNull()
    expect(findStaff('สมชาย รักไทย', [...staff, { id: 's3', firstName: 'สมชาย', lastName: 'รักไทย' }]).id).toBe('s3')
    expect(findStaff('พี่บี', staff).id).toBe('s1'); expect(findStaff('สมชาย (บี)', staff).id).toBe('s1')
    expect(findStaff('สมชาย รักไทย', staff)).toBeNull() // คนละนามสกุล = ไม่ใช่คนนี้
    expect(findStaff('น.ส.วิภา สุขใจ', staff).id).toBe('s2'); expect(findStaff('พี่', staff)).toBeNull()
  })
  it('next step (v1.0.2903): corporate quote / post draft / customer messages', () => {
    const c = { today: T }
    expect(linkNext(read('fleet_request', SAMPLES.fleet_request))).toMatchObject({ corp: true, go: '/b2b/quotes?new=1' })
    expect(linkNext(read('fleet_request', { ...SAMPLES.fleet_request, kind: 'gov' }))).toBeNull()
    expect(linkNext(read('event_plan', SAMPLES.event_plan)).social).toContain('05/01/2570 – 11/01/2570')
    expect(linkNext(read('event_plan', null))).toBeNull(); expect(linkNext(read('license_doc', SAMPLES.license_doc))).toBeNull()
    expect(linkCopy(read('service_doc', SAMPLES.service_doc), c).text).toContain('28/12/2569 เวลา 10:00 น.')
    expect(linkCopy(read('service_doc', { ...SAMPLES.service_doc, date: '2026-01-01' }), c)).toBeNull()
    expect(linkCopy(read('holiday_notice', [...SAMPLES.holiday_notice, { name: 'เปิดปกติ', date: '2027-01-03', open: true }, { name: 'ผ่านแล้ว', date: '2026-01-01' }]), c).text).not.toMatch(/เปิดปกติ|ผ่านแล้ว/)
    for (const k of LINK_CATEGORIES) { const x = linkCopy(read(k, SAMPLES[k]), c); if (x) { expect(x.text, k).not.toMatch(/undefined|null|NaN|false/); expect(x.label, k).toBeTruthy() } }
  })
  it('cars on order → customers waiting (first booked first), sellers told', () => {
    const bookings = [
      { id: 'b2', custName: 'สอง', model: 'S05', brand: 'DEEPAL', colorOut: 'ขาว', status: 'รอรถ', bookingDate: '2026-12-02', salesName: 'บี' },
      { id: 'b1', custName: 'หนึ่ง', model: 'S05', brand: 'DEEPAL', colorOut: 'ขาว', status: 'รอรถ', bookingDate: '2026-12-01', salesName: 'เอ' },
      { id: 'b3', custName: 'มีถังแล้ว', model: 'S05', brand: 'DEEPAL', colorOut: 'ขาว', status: 'รอรถ', vin: 'X', salesName: 'เอ' },
      { id: 'b4', custName: 'สีอื่น', model: 'S05', brand: 'DEEPAL', colorOut: 'ดำ', status: 'รอรถ', salesName: 'เอ' },
    ]
    const r = read('car_order', [{ orderNo: 'P1', brand: 'DEEPAL', model: 'S05', color: 'ขาว', qty: 1, expectedDate: '2027-01-15' }, { orderNo: 'P1', brand: 'DEEPAL', model: 'S05', qty: 1 }])
    const lines = linkMore(r, { ...ctx, bookings }).join('\n')
    expect(lines).toMatch(/2 คน[^]*หนึ่ง \(เอ\)[^]*15\/01\/2570[^]*สอง|2 คน[^]*หนึ่ง/); expect(lines).not.toContain('มีถังแล้ว')
    const n = linkSellerNotices(r, linkPlan(r, { ...ctx, bookings }), { ...ctx, bookings })
    expect(n[0]).toMatchObject({ names: ['เอ'], title: '📦 สั่งรถของ หนึ่ง แล้ว' }); expect(n).toHaveLength(2)
    expect(linkMore(r, ctx)).toEqual([])
  })
  it('ads: a newer screenshot updates totals, never lowers them (v1.0.2904)', () => {
    const r = read('ad_result', SAMPLES.ad_result), old = [{ id: 'm1', name: 'S05 ผ่อนเบา', spent: 9000, reach: 90000, leads: 40, sales: 2 }]
    const p = linkPlan(r, { ...ctx, existing: { marketing_campaigns: old } })
    expect(p.items).toHaveLength(1)
    expect(p.updates).toEqual([expect.objectContaining({ id: 'm1', patch: { spent: 12500.75, leads: 50 }, before: { spent: 9000, leads: 40 } })])
    expect(linkDoneLines(r, p).join(' ')).toContain('อัปเดตของเดิม 1')
    expect(linkMore(r, ctx)[0]).toContain('ลีดถูกสุด: คลิป TikTok')
  })
  it('car order: new expected date updates the order, arrived cars stay', () => {
    const r = read('car_order', [{ orderNo: 'P1', model: 'S05', color: 'ขาว', qty: 1, expectedDate: '2027-02-01' }])
    const o = { id: 'o1', orderNo: 'P1', model: 'S05', color: 'ขาว', expectedDate: '2027-01-15', status: 'ordered' }
    expect(linkPlan(r, { ...ctx, existing: { vehicle_orders: [o] } }).updates[0].patch).toEqual({ expectedDate: '2027-02-01' })
    expect(linkPlan(r, { ...ctx, existing: { vehicle_orders: [{ ...o, status: 'arrived' }] } })).toMatchObject({ updates: [], dups: 1 })
  })
  it('PDI: matched to stock and to the customer, never passed by itself', () => {
    const r = read('pdi_form', SAMPLES.pdi_form), c = { ...ctx, vehicles: [{ id: 'v9', vin: 'LVTDB123456789012', model: 'S07', brand: 'DEEPAL' }], bookings: [{ vin: 'LVTDB123456789012', custName: 'เอ', deliveryDate: '2026-12-28' }] }
    const p = linkPlan(r, c)
    expect(p.items[0].data).toMatchObject({ vehicleId: 'v9', status: 'inprogress', brand: 'DEEPAL' }); expect(p.tasks).toHaveLength(1)
    expect(linkMore(r, c)[0]).toContain('28/12/2569')
    expect(linkPlan(r, { ...c, existing: { pdi: [{ id: 'p1', vin: 'LVTDB123456789012', status: 'passed', defects: [] }] } })).toMatchObject({ items: [], updates: [], dups: 1 })
    expect(linkPlan(r, { ...c, existing: { pdi: [{ id: 'p1', vin: 'LVTDB123456789012', status: 'inprogress', defects: ['เดิม'] }] } }).updates[0].patch.defects).toHaveLength(3)
  })
})

// (v1.0.2930) ใบนับสต็อก × รถในระบบ
import { stockCount } from './docLinks.js'
describe('ใบตรวจนับสต็อก', () => {
  const V = [{ id: '1', vin: 'LVTDB000000111111', model: 'S05', location: 'โชว์รูม' }, { id: '2', vin: 'LVTDB000000222222', model: 'S07', location: 'ลานหลัง A' }, { id: '3', vin: 'LVTDB000000333333', model: 'S07', location: 'โชว์รูม' }, { id: '4', vin: 'LVTDB000000444444', model: 'S05', status: 'sold' }]
  const count = (link, vs = V) => stockCount(read('stock_count', link).links[0], vs)
  it('หาไม่เจอ · เกินมา · ผิดที่ · คันที่ขายแล้ว', () => {
    const r = count({ cars: [{ vin: 'LVTDB000000111111', loc: 'ลานหลัง B' }, { vin: '222222' }, { vin: '444444' }, { vin: '999999', model: 'X' }] })
    expect(r.found.map(v => v.id)).toEqual(['1', '2']); expect(r.missing.map(v => v.id)).toEqual(['3'])
    expect(r.moved.map(m => m.to)).toEqual(['ลานหลัง B']); expect(r.extra.map(e => e.sold)).toEqual([true, false]); expect(r.partial).toBe(false)
  })
  it('นับแค่จุดเดียว/บางส่วน → ไม่เหมาว่าที่เหลือหาย', () => {
    expect(count({ place: 'โชว์รูม', cars: [{ vin: '111111' }] }).missing.map(v => v.id)).toEqual(['3'])
    const r = count({ cars: [{ vin: '111111' }, { vin: '222222', found: false }] }, [...V, { id: '5', vin: 'LVTDB000000555555' }, { id: '6', vin: 'LVTDB000000666666' }, { id: '7', vin: 'LVTDB000000777777' }])
    expect(r.partial).toBe(true); expect(r.missing.map(v => v.id)).toEqual(['2'])
  })
  it('เลขท้ายตรงสองคัน = ไม่เดา · อ่านสต็อกไม่ได้ = ไม่บันทึก', () => {
    expect(count({ cars: [{ vin: '1111' }] }, [{ vin: 'AAAA1111' }, { vin: 'BBBB1111' }]).found).toEqual([])
    expect(linkPlan(read('stock_count', { cars: [{ vin: '111111' }] }), { today: T }).blocked).toHaveLength(1)
  })
})
