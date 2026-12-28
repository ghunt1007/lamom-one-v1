import { describe, it, expect } from 'vitest'
import { pace, priceKey, priceSignals, paceRows, paceText } from './priceSignals.js'
import { shopAsk, referralText } from './shopAsk.js'
import { agingRows } from './stockAnalysis.js'
import { pastOffers, oldCarAnswer } from './oldCarAsk.js'

describe('v1.0.3279', () => {
  it('ดูก่อนปรับราคา: ใช้ยอดจองกับสต็อกจริง ไม่คิดราคาให้', () => {
    const b = (d, o = {}) => ({ brand: 'DEEPAL', model: 'S05', bookingDate: d, ...o })
    const p = pace({ brand: 'DEEPAL', model: 'S05' }, [b('2026-12-01'), b('2026-11-01'), b('2026-10-05'), b('2026-08-01'), b('2026-12-02', { deleted: true })], 6, '2026-12-28')
    expect(p).toEqual({ booked: 3, months: 6 })
    expect(priceKey({ brand: 'DEEPAL', model: 'S07 (2026)' })).toBe(priceKey({ brand: 'Deepal', model: 'S07' }))
    expect(priceSignals({ stock: 6, ...p })[0].text).toContain('6 เดือน')
    expect(priceSignals({ stock: 2, booked: 0, months: null })[0].text).toContain('ยังไม่มีใครจอง')
    expect(priceSignals({ stock: 0, booked: 4, months: 0 })[0].tone).toBe('success')
    expect(priceSignals({ stock: 0, booked: 0, months: null })).toEqual([])
    const t = priceSignals({ stock: 1, booked: 6, months: 0.5, oldest: 120, price: 900000, rival: 880000, disc: { avg: 8000, n: 5 } }).map(x => x.text).join('|')
    expect(t).toContain('120 วัน'); expect(t).toContain('ถูกกว่าเรา ฿20,000'); expect(t).toContain('฿8,000/คัน (5 ใบ)')
  })
  it('อายุสต็อกไม่นับรถที่ขายแล้วหรือกำลังขนส่ง', () => {
    const v = (status, arrivedAt) => ({ brand: 'DEEPAL', model: 'S05', status, arrivedAt })
    expect(agingRows([v('available', '2026-12-18'), v('sold', '2026-01-01'), v('transit', '2026-01-01'), v('available', '')], '2026-12-28')).toEqual([{ key: 's05', days: 10 }])
  })
  it('ราคาที่ร้านเคยเสนอรุ่นเดียวกัน', () => {
    const rows = [{ oldCar: 'Honda City 2018', offerPrice: 300000, date: '2026-10-01' }, { oldCar: 'Honda City 2012', offerPrice: 150000 }, { oldCar: 'Honda City 2019', offerPrice: 0 }]
    expect(pastOffers(rows, 'honda city 2018').map(r => r.offerPrice)).toEqual([300000]); expect(pastOffers(rows, '')).toEqual([])
    expect(oldCarAnswer(rows, { car: 'honda city 2018', year: 2018 }).n).toBe(1)
  })
  it('LAMI: รุ่นไหนควรดูราคา · พอขายกี่เดือน · รางวัลแนะนำเพื่อน', () => {
    expect(shopAsk('ควรลดราคารุ่นไหน')).toMatchObject({ kind: 'pace', slow: true }); expect(shopAsk('S05 พอขายอีกกี่เดือน').kind).toBe('pace')
    expect(shopAsk('รางวัลแนะนำเพื่อนเท่าไหร่').kind).toBe('referral'); expect(shopAsk('ลดราคา S05 ได้ไหม')).toBeNull()
    const v = (model, arrivedAt) => ({ brand: 'DEEPAL', model, status: 'available', arrivedAt })
    const rows = paceRows([v('S05', '2026-12-20'), v('L07', '2026-09-01')], [1, 2, 3, 4].map(() => ({ brand: 'DEEPAL', model: 'S05', bookingDate: '2026-12-10' })), '2026-12-28')
    expect(paceText(rows, { slow: true })).toContain('L07'); expect(paceText(rows, { slow: true })).not.toContain('S05')
    expect(paceText(rows, { q: 'S05 พอขายอีกกี่เดือน' })).toContain('ไม่ถึงเดือน'); expect(paceText([], {})).toContain('ไม่มีรถพร้อมขาย')
    expect(referralText([])).toContain('ยังไม่ได้ตั้ง'); expect(referralText([{ name: 'ทอง', min: 5, reward: 3000 }])).toContain('฿3,000')
  })
})
