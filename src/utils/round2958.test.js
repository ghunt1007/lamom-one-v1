import { describe, it, expect } from 'vitest'
import { splitOldCar, usedFromTrade, sameUsed, openTradeOf, plateNo } from './usedTrade.js'
import { linkPlan, linkMore, linkCols } from './docLinks.js'
import { parseDocReply } from './docReader.js'
import { salesAlias } from './salesPhrase.js'
import { templateDraft } from './draftTemplates.js'

const T = '2026-12-24'
describe('v1.0.2958 รถเทิร์น → รถมือสอง', () => {
  const t = { id: 't1', customer: 'สมศรี', oldCar: 'Honda City 2561', plate: '1กข 1234 กทม.', mileage: 82000, offerPrice: 290000, status: 'accepted', outstandingLoan: 50000 }
  it('อ่านรุ่น/ปี/ทะเบียน', () => {
    expect(splitOldCar('Honda City 2561')).toEqual({ brand: 'Honda', model: 'City', year: 2018 })
    expect(splitOldCar('Toyota Yaris Ativ (2020)')).toEqual({ brand: 'Toyota', model: 'Yaris Ativ', year: 2020 })
    expect(plateNo('1กข1234')).toBe(plateNo('1กข 1234 กทม.')); expect(plateNo('—')).toBe('')
  })
  it('รับรถแล้ว → รถมือสอง 1 คัน ไม่ซ้ำ + เตือนติดไฟแนนซ์', () => {
    const u = usedFromTrade(t, T)
    expect(u).toMatchObject({ brand: 'Honda', year: 2018, appraisal: 290000, status: 'inspection', tradeInId: 't1' }); expect(u.note).toContain('50,000')
    expect(sameUsed(t, u)).toBe(true); expect(sameUsed({ ...t, id: 't2', plate: '—' }, { ...u, plate: '-' })).toBe(false)
    expect(usedFromTrade({ oldCar: '—' }, T)).toBe(null)
  })
  it('โยนใบรับซื้อ → ปิดรายการรถเทิร์นที่ทะเบียนตรงให้ด้วย', () => {
    const r = parseDocReply(JSON.stringify({ category: 'used_buy', title: 'x', summary: 's', keyPoints: ['k'], link: [{ brand: 'Honda', model: 'City', plate: '1กข1234', price: 290000 }] }))
    expect(linkCols(r)).toEqual(['used_cars', 'trade_ins'])
    const c = { today: T, existing: { used_cars: [], trade_ins: [t] } }, p = linkPlan(r, c)
    expect(p.items[0].data.tradeInId).toBe('t1'); expect(p.updates).toMatchObject([{ col: 'trade_ins', id: 't1', patch: { status: 'received' }, before: { status: 'accepted' } }])
    expect(linkMore(r, c).join()).toContain('รับรถแล้ว')
    expect(openTradeOf({ plate: '1กข1234' }, [t, { ...t, id: 't2' }])).toBe(null)
  })
})
it('v1.0.2958 คำพูดของเซลส์', () => {
  for (const [q, want] of [['มาลีรอโปรใหม่', 'จด มาลี รอโปรใหม่'], ['ใครติดบูโร', 'ใครบอกว่าติดบูโร'], ['ใครขอลดราคาบ้าง', 'ใครบอกว่าขอลด'], ['วันนี้ใครมารับรถ', 'นัดส่งมอบวันนี้มีใครบ้าง'], ['ออกรถใช้เงินเท่าไหร่', 'ค่าใช้จ่ายวันออกรถ'], ['S07 มีสีอะไรพร้อมส่ง', 'สต็อก S07'], ['ใครรอโปรใหม่', 'ใครรอโปรใหม่'], ['S07 มีสีอะไรบ้าง', 'S07 มีสีอะไรบ้าง']]) expect([q, salesAlias(q)]).toEqual([q, want])
  expect(templateDraft('ลูกค้าบอกว่าแฟนไม่ให้ซื้อ ตอบยังไง', { model: 'S07' })).toContain('ที่บ้านสบายใจ')
})

import { referralProgress, referralReady } from './referralProgress.js'
it('v1.0.2958 เพื่อนที่ถูกแนะนำจอง/รับรถแล้วหรือยัง', () => {
  const r = { referee: 'ก้อง ใจกล้า', refereePhone: '0899998888', submitDate: '2026-12-01', status: 'pending' }
  const b = o => ({ id: 'b', phone: '089-999-8888', custName: 'ก้อง', bookingNo: 'BK-1', bookingDate: '2026-12-05', status: 'รอรถ', ...o })
  expect(referralProgress(r, [])).toBe(null)
  expect(referralProgress(r, [b()]).state).toBe('booked')
  expect(referralProgress(r, [b({ status: 'ถอนจอง' }), b({ status: 'ส่งมอบแล้ว' })]).state).toBe('delivered')
  expect(referralProgress(r, [b({ bookingDate: '2026-11-05' })])).toBe(null) // จองก่อนถูกแนะนำ
  expect(referralProgress({ ...r, refereePhone: '', referee: 'ก้อง' }, [b()])).toBe(null)
  expect(referralReady(r, [b({ status: 'ส่งมอบแล้ว' })])).toBe(true); expect(referralReady({ ...r, status: 'paid' }, [b({ status: 'ส่งมอบแล้ว' })])).toBe(false)
})
