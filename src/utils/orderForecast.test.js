import { describe, it, expect } from 'vitest'
import { orderForecast, leadCloseRate, forecastOrderLines, orderForecastText } from './orderForecast.js'

const today = '2026-11-21'
const bk = (o) => ({ brand: 'DEEPAL', model: 'S07', colorOut: 'ขาว', status: 'ส่งมอบแล้ว', bookingDate: '2026-10-01', custName: 'ลูกค้า', ...o })
const car = (o) => ({ brand: 'DEEPAL', model: 'S07', color: 'ขาว', status: 'available', vin: '', ...o })

describe('orderForecast', () => {
  it('จอง 9 คันใน 90 วัน (3/เดือน) ช่วงรอรถ 30 วัน → คาดจองเพิ่ม 3 คัน · มีรถว่าง 1 → แนะนำสั่ง 2', () => {
    const bookings = Array.from({ length: 9 }, (_, i) => bk({ bookingDate: `2026-10-${String(i + 1).padStart(2, '0')}` }))
    const fc = orderForecast({ bookings, vehicles: [car({ vin: 'A1' })], today, leadDays: 30 })
    const m = fc.models[0]
    expect(m).toMatchObject({ car: 'DEEPAL S07', sold: 9, perMonth: 3, expected: 3, have: 1, spare: 1, suggest: 2, coverDays: 10 })
    expect(m.colors[0]).toMatchObject({ color: 'ขาว', suggest: 2 })
    expect(fc.total).toBe(2)
  })
  it('ไม่นับใบถอนจอง และใบจองเก่ากว่า 90 วัน', () => {
    const fc = orderForecast({ bookings: [bk({ status: 'ถอนจอง' }), bk({ bookingDate: '2026-01-01' })], today })
    expect(fc.models).toEqual([])
  })
  it('แบ่งสีตามสัดส่วนที่ลูกค้าจอง · ลูกค้าจองรอที่ขาดอยู่ต้องสั่งเสมอ', () => {
    const bookings = [
      ...Array.from({ length: 6 }, () => bk()),
      ...Array.from({ length: 3 }, () => bk({ colorOut: 'ดำ' })),
      bk({ colorOut: 'เทา', status: 'รอรถ', bookingDate: '2026-01-05' }), // จองรอ (เก่า) สีเทา
    ]
    const fc = orderForecast({ bookings, today, leadDays: 30 })
    const by = Object.fromEntries(fc.models[0].colors.map(c => [c.color, c.suggest]))
    expect(by).toEqual({ ขาว: 2, ดำ: 1, เทา: 1 })
  })
  it('ลีดร้อน/อุ่นตามรุ่นที่สนใจ · รุ่นใหม่ไม่มีประวัติสี → ยังไม่รู้สี', () => {
    const customers = [
      ...Array.from({ length: 10 }, () => ({ stage: 'lead', temperature: 'hot', interestedModel: 'AION V' })),
      { stage: 'lead', temperature: 'hot', interestedModel: 'AION V', bookingId: 'x' },
      { stage: 'customer', temperature: 'hot', interestedModel: 'AION V' },
      { stage: 'lead', temperature: 'cold', interestedModel: 'AION V' },
    ]
    expect(orderForecast({ customers, today }).models[0]).toMatchObject({ hot: 10, leads: 0, suggest: 0 }) // ยังไม่มีประวัติปิด = ไม่เดา
    const fc = orderForecast({ customers, today, hotClose: 0.3 })
    expect(fc.models[0]).toMatchObject({ hot: 10, leads: 3, unassigned: 3, suggest: 3 })
    expect(forecastOrderLines(fc)).toEqual([])
    expect(orderForecastText(fc)).toContain('ยังไม่รู้สี 3')
  })
  it('(v1.0.3325) อัตราปิดจากลูกค้าจริง · ลีดไม่บวกซ้อนกับยอดจองที่คาด', () => {
    const old = Array.from({ length: 20 }, (_, i) => ({ temperature: 'hot', createdAt: '2026-09-01', stage: i < 5 ? 'delivered' : 'lead', isLost: i >= 5 }))
    expect(leadCloseRate(old, 'hot', today)).toBe(0.25)
    expect(leadCloseRate(old.slice(1), 'hot', today)).toBe(null)
    const bookings = Array.from({ length: 9 }, () => bk()), hot = Array.from({ length: 10 }, () => ({ stage: 'lead', temperature: 'hot', interestedModel: 'DEEPAL S07' }))
    expect(orderForecast({ bookings, customers: hot, today, leadDays: 30, hotClose: 0.3 }).models[0].suggest).toBe(3)
    expect(orderForecast({ bookings, customers: hot, today, leadDays: 30, hotClose: 0.6 }).models[0].suggest).toBe(6)
  })
  it('หักร่างใบสั่งที่ทำไว้แล้ว ตอนทำร่างเพิ่ม', () => {
    const bookings = [bk({ status: 'รอรถ' }), bk({ status: 'รอรถ' })]
    const fc = orderForecast({ bookings, orders: [{ brand: 'DEEPAL', model: 'S07', color: 'ขาว', status: 'draft', qty: 1 }], today, leadDays: 30 })
    const lines = forecastOrderLines(fc)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ model: 'S07', color: 'ขาว' })
    expect(lines[0].qty).toBe(fc.models[0].colors[0].suggest - 1)
  })
  it('พอแล้ว → ข้อความบอกว่าพอ', () => {
    const fc = orderForecast({ bookings: [bk()], vehicles: [car({ vin: 'A' }), car({ vin: 'B' })], today, leadDays: 30 })
    expect(fc.total).toBe(0)
    expect(orderForecastText(fc)).toContain('พอ')
  })
})

describe('LAMI คาดการณ์สั่งรถ', () => {
  it('จับคำถาม forecast ไม่ชนกับ lowstock/incoming', async () => {
    const oq = await import('./opsQuestions.js')
    expect(oq.parseOpsSpec('คาดการณ์สั่งรถเดือนหน้า')?.kind).toBe('forecast')
    expect(oq.parseOpsSpec('เดือนหน้าควรสั่งรถกี่คัน')?.kind).toBe('forecast')
    expect(oq.parseOpsSpec('ต้องสั่งรถรุ่นอะไรสีอะไรบ้าง')?.kind).toBe('lowstock')
    expect(oq.parseOpsSpec('รถที่กำลังจะมาถึงมีกี่คัน')?.kind).toBe('incoming')
    const r = oq.forecastAnswer([], [bk({ status: 'รอรถ' })], [], [], { today, leadDays: 30 })
    expect(r.n).toBeGreaterThan(0)
    expect(r.text).toContain('DEEPAL S07')
  })
})

describe('จับคู่รุ่นของลีด', () => {
  it('ลีดพิมพ์รุ่นยาว นับเข้ารุ่นที่มีอยู่', () => {
    const fc = orderForecast({ bookings: [bk()], customers: [{ stage: 'pp', temperature: 'hot', interestedModel: 'DEEPAL S07 Long Range AWD' }], today })
    expect(fc.models).toHaveLength(1)
    expect(fc.models[0]).toMatchObject({ car: 'DEEPAL S07', hot: 1 })
  })
})

describe('สต็อกเกิน (v1.0.1240)', () => {
  it('รถว่างเกิน 120 วันของยอดขาย หรือมีรถว่างแต่ไม่มีใครจอง → overstock', () => {
    const vehicles = Array.from({ length: 5 }, (_, i) => car({ vin: 'V' + i }))
    const fc = orderForecast({ bookings: [bk({ bookingDate: '2026-11-01' })], vehicles: [...vehicles, car({ model: 'L07', vin: 'L1' })], today })
    const by = Object.fromEntries(fc.models.map(m => [m.car, m.overstock]))
    expect(by).toEqual({ 'DEEPAL S07': true, 'DEEPAL L07': true })
    expect(orderForecastText(fc)).toContain('สต็อกเกิน')
    const ok = orderForecast({ bookings: Array.from({ length: 9 }, () => bk()), vehicles: [car({ vin: 'A' })], today })
    expect(ok.models[0].overstock).toBe(false)
  })
})

describe('forecastOrderMessage (v1.0.1257)', () => {
  it('แยกยี่ห้อ/รุ่น/สี ไม่มีชื่อลูกค้า · ไม่มีอะไรต้องสั่ง = ข้อความว่าง', async () => {
    const { forecastOrderMessage } = await import('./orderForecast.js')
    const fc = { leadDays: 45, models: [
      { brand: 'DEEPAL', model: 'S07', car: 'DEEPAL S07', suggest: 3, unassigned: 1, colors: [
        { color: 'ขาว', suggest: 2, waitNames: ['สมชาย'] }, { color: 'ไม่ระบุสี', suggest: 0 }, { color: 'ดำ', suggest: 0 }] },
      { brand: '', model: '', car: 'L07', suggest: 1, unassigned: 0, colors: [{ color: 'ไม่ระบุสี', suggest: 1 }] },
      { brand: 'DEEPAL', model: 'S05', car: 'DEEPAL S05', suggest: 0, colors: [] },
    ] }
    const t = forecastOrderMessage(fc, '22/11/2569')
    expect(t).toContain('📦 ขอสั่งรถ (22/11/2569) — ต้องการรถภายใน ~45 วัน')
    expect(t).toContain('【DEEPAL】\nS07 รวม 3 คัน\n  • สีขาว 2 คัน\n  • ยังไม่ระบุสี 1 คัน')
    expect(t).toContain('【อื่นๆ】\nL07 รวม 1 คัน\n  • ยังไม่ระบุสี 1 คัน')
    expect(t).toContain('รวมทั้งหมด 4 คัน')
    expect(t).not.toContain('สมชาย')
    expect(t).not.toContain('S05')
    expect(forecastOrderMessage({ leadDays: 45, models: [fc.models[2]] })).toBe('')
  })
})
