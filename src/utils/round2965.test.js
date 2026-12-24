import { describe, it, expect } from 'vitest'
import { salesAlias } from './salesPhrase.js'
import { parseQuoteSpec, quoteStats, oldPriceQuotes, oldPriceText } from './quoteQuestions.js'

describe('v1.0.2965', () => {
  const cars = [{ id: 'v1', brand: 'DEEPAL', model: 'S07 (2026)', variant: 'Standard', price: 1049000 }, { id: 'v2', brand: 'DEEPAL', model: 'S05', variant: 'BEV MAX', price: 999000 }]
  const q = o => ({ status: 'sent', createdDate: '2026-12-20', validUntil: '2026-12-30', customerName: 'มานะ', brand: 'DEEPAL', model: 'S07 (2026)', variant: 'Standard', vehicleLabel: 'S07', basePrice: 1099000, ...o })
  it('ใบเสนอที่ราคาไม่ตรงกับตอนนี้: เทียบด้วย id หรือชื่อรุ่น · ข้ามใบหมดอายุ/จองแล้ว', () => {
    const st = quoteStats({ today: '2026-12-24', quotes: [q({}), q({ customerName: 'มานี', vehicleId: 'v2', basePrice: 979000 }), q({ customerName: 'ตรง', basePrice: 1049000 }), q({ customerName: 'หมด', validUntil: '2026-12-01' }), q({ customerName: 'ตกลง', status: 'accepted' }), q({ customerName: 'ไม่รู้รุ่น', model: 'X' })] })
    expect(oldPriceQuotes(st, cars).map(x => [x.q.customerName, x.diff])).toEqual([['มานะ', -50000], ['มานี', 20000]])
    expect(oldPriceText(st, cars)).toMatch(/ราคาลงแล้ว 1 ใบ[\s\S]*1,099,000 → 1,049,000[\s\S]*ราคาขึ้นแล้ว 1 ใบ/)
    expect(oldPriceText(quoteStats({ quotes: [], today: '2026-12-24' }), cars)).toMatch(/^✅/)
  })
  it('ถามต่อหลังโยนเอกสาร', () => {
    expect(parseQuoteSpec(salesAlias('ราคาใหม่กระทบใครบ้าง'))).toEqual({ focus: 'oldprice' })
    expect(parseQuoteSpec('ใบเสนอไหนใกล้หมดอายุ')).toEqual({ focus: 'expiring' })
    for (const [a, b] of [['แคมเปญที่โยนเมื่อวานใช้กับใครได้บ้าง', 'ลูกค้าที่ควรแจ้งโปร'], ['โปรใหม่ใช้กับสมชายได้ไหม', 'โปรของสมชาย'], ['ใครมีใบเสนอคู่แข่ง', 'ใครเอาใบเสนอร้านอื่นมา'], ['รถที่เข้าใหม่ตรงกับใครจอง', 'รถเข้าแล้วใครรออยู่'],
      ['สมชายมาโชว์รูมกับแฟน', 'สมชายมาที่ร้านแล้ว กับแฟน'], ['ลูกค้ามาโชว์รูมวันนี้กี่คน', 'ใครมาโชว์รูมวันนี้'], ['สมชายมี Civic 2018 จะเทิร์น', 'สมชายมีรถเทิร์น Civic 2018'], ['สมชายงบ 15000 ต่อเดือน ได้รุ่นไหน', 'ผ่อนเดือนละ 15000 ได้รถอะไร'],
      ['ยอดปิดรถเก่าสมชาย', 'รถเก่าสมชายตีราคาเท่าไหร่'], ['ส่งเอกสารสมชายให้ไฟแนนซ์', 'ยื่นไฟแนนซ์ สมชาย'], ['ส่งเอกสารสมชายให้ไฟแนนซ์แล้ว', 'สมชายส่งไฟแนนซ์แล้ว'], ['สมชายจัดไฟแนนซ์ได้เท่าไหร่', 'สมชายผ่อนไหวไหม']]) expect(salesAlias(a), a).toBe(b)
  })
})
