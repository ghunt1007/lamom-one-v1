import { describe, it, expect } from 'vitest'
import { parseLineCommand } from '../../workers/daily-report.js'
import { reviewAskName, reviewAskAnswer } from './reviewAsk.js'
import { cleanLinks, linkPlan, linkDoneLines, linkMore, linkAllowed, linkHistorySafe } from './docLinks.js'
import { withStockCost, salesRowsFromBookings } from './salesRows.js'
import { catFromWords } from './docReader.js'

const V = 'LVTDB123456789012', r = rows => ({ category: 'car_invoice', links: cleanLinks('car_invoice', rows) })
describe('v1.0.2936 ใบกำกับภาษีค่ารถ', () => {
  it('พิมพ์บอกชนิดได้', () => expect(catFromWords('ใบกำกับภาษีค่ารถ')).toBe('car_invoice'))
  it('ใส่ต้นทุนทั้งรถในสต็อกและใบจอง · ย้อนกลับได้', () => {
    const p = linkPlan(r([{ vin: V, cost: '950,000' }]), { existing: { vehicles: [{ id: 'v1', vin: V }] }, bookings: [{ id: 'b0', vin: V, status: 'ถอนจอง' }, { id: 'b1', vin: V, cost: 0, price: 1000000, custName: 'มานะ' }] })
    expect(p.items).toEqual([]); expect(p.updates.map(u => [u.col, u.id, u.patch.cost])).toEqual([['bookings', 'b1', 950000], ['vehicles', 'v1', 950000]])
    expect(p.updates[0].before).toEqual({ cost: 0 })
  })
  it('มีต้นทุนอยู่แล้ว = ไม่แก้ทับ บอกถ้าไม่ตรง', () => {
    const c = { existing: { vehicles: [{ id: 'v1', vin: V, cost: 900000 }] }, bookings: [] }, x = r([{ vin: V, cost: 950000 }])
    expect(linkPlan(x, c)).toMatchObject({ updates: [], items: [] }); expect(linkPlan(x, c).blocked[0].why).toContain('ไม่แก้ทับ')
    expect(linkMore(r([{ vin: V, cost: 900000 }]), c)).toEqual([])
  })
  it('รถส่งมอบไปแล้ว (ไม่อยู่ในสต็อก) ลงที่ใบจอง · ไม่รู้จักรถ = บอก ไม่สร้างรถเอง', () => {
    const c = { existing: { vehicles: [] }, bookings: [{ id: 'b1', vin: V, status: 'ส่งมอบแล้ว' }] }
    const p = linkPlan(r([{ vin: V, cost: 950000 }, { vin: 'LVTDB999999999999', cost: 800000 }]), c)
    expect(p.updates.map(u => u.id)).toEqual(['b1']); expect(p.items).toEqual([]); expect(p.blocked).toHaveLength(1)
    expect(linkDoneLines(r([]), p).join()).toContain('…999999')
  })
  it('ก่อน VAT คิดเป็นรวม VAT · ยอดเพี้ยนทิ้ง · เห็นเฉพาะการเงิน/ผู้จัดการ', () => {
    expect(cleanLinks('car_invoice', [{ vin: V, cost: 1000000, exVat: true }, { vin: V, cost: 5000 }, { cost: 900000 }]).map(x => x.cost)).toEqual([1070000])
    expect(linkAllowed('car_invoice', 'sales')).toBe(false); expect(linkAllowed('car_invoice', 'finance')).toBe(true)
    expect(JSON.stringify(linkHistorySafe(r([{ vin: V, cost: 950000 }])))).not.toContain('950000')
  })
  it('ใบจองที่ยังไม่มีต้นทุน ใช้ต้นทุนรถเลขถังเดียวกัน', () => {
    const rows = salesRowsFromBookings(withStockCost([{ id: 'a', vin: V.toLowerCase(), price: 1e6 }, { id: 'b', vin: V, price: 1e6, cost: 5e5 }, { id: 'c', price: 1e6 }], [{ vin: V, cost: 950000 }]))
    expect(rows.map(r => r.cost)).toEqual([950000, 500000, 0])
  })
})

describe('ขอรีวิว', () => {
  const d = { customers: [{ id: 'c1', firstName: 'มานะ', lastName: 'ทดสอบ', phone: '0800000001' }], bookings: [{ customerId: 'c1', status: 'ส่งมอบแล้ว', model: 'S07' }] }
  it('จับชื่อ', () => {
    for (const q of ['ขอรีวิวจากมานะ', 'ขอรีวิว มานะ', 'ข้อความขอรีวิวมานะ', 'มานะรับรถแล้ว ขอรีวิว']) expect(reviewAskName(q), q).toBe('มานะ')
    for (const q of ['รีวิวลูกค้าเดือนนี้', 'ขอรีวิวรถ', 'ลิงก์รีวิว', 'รีวิวร้านเป็นไง', 'ขอรีวิวจากลูกค้า']) expect(reviewAskName(q), q).toBe('')
  })
  it('ข้อความพร้อมส่ง · มีเรื่องร้องเรียนค้าง = เตือน · ยังไม่รับรถ = ยังไม่ขอ', () => {
    expect(reviewAskAnswer({ cust: 'มานะ' }, { ...d, company_profile: [{ reviewUrl: 'https://g.page/r/test' }] }).text).toContain('https://g.page/r/test')
    expect(reviewAskAnswer({ cust: 'มานะ' }, { ...d, complaints: [{ customerId: 'c1', status: 'open', subject: 'รอนาน' }] }).text).toContain('แก้เรื่องนี้ให้จบก่อน')
    expect(reviewAskAnswer({ cust: 'มานะ' }, { ...d, bookings: [] }).text).toContain('ยังไม่รับรถ')
  })
})

describe('ประโยคจากหน้างาน → LINE', () => {
  it('ไฟแนนซ์ขอเอกสารเพิ่ม = จดที่ลูกค้า · รับรถแล้วขอรีวิว = ข้อความรีวิว · ส่งเลขบัญชี', () => {
    expect(parseLineCommand('ไฟแนนซ์ขอเอกสารเพิ่ม มานะ สเตทเมนท์').type).toBe('note')
    expect(parseLineCommand('มานะรับรถแล้ว ขอรีวิว')).toMatchObject({ kind: 'reviewask', spec: { cust: 'มานะ' } })
    expect(parseLineCommand('ส่งเลขบัญชีให้มานะ').type).toBe('bankacct')
    expect(parseLineCommand('เอกสารไฟแนนซ์ใช้อะไรบ้าง').type).toBe('findocs')
  })
})
