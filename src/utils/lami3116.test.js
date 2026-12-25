import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseBookingListSpec } from './bookingQuestions.js'
import { parseListSpec } from './listQuestions.js'
import { isOwedQuestion, parseOpsSpec } from './opsQuestions.js'
import { rivalBrandsAnswer, brandOf, isRivalBrandQuestion } from './rivalBrands.js'

describe('v1.0.3116', () => {
  it('ยังไม่ได้ยื่นไฟแนนซ์ = ใบจองที่ยังไม่ส่งเคส (ไม่ใช่รอผล)', () => {
    expect(parseBookingListSpec(normalizeQuery('ลูกค้าคนไหนจองแล้วยังไม่ได้ยื่นไฟแนนซ์'))?.noSubmit).toBe(true)
    expect(parseBookingListSpec(normalizeQuery('ใครรอไฟแนนซ์'))?.statuses).toContain('รอผลไฟแนนซ์')
  })
  it('"สมชายมีลูกค้า hot กี่คน" = ของเซลส์คนนั้น', () => {
    expect(parseListSpec('สมชายมีลูกค้า hot กี่คน')).toMatchObject({ temp: 'hot', seller: true })
    expect(parseListSpec('ฉันมีลูกค้า hot กี่คน')?.seller).toBeUndefined()
    expect(parseListSpec('วันนี้มีลูกค้า hot กี่คน')?.seller).toBeUndefined()
  })
  it('ของแถมที่ยังไม่ได้ให้ลูกค้า = ของค้างส่ง', () => {
    expect(isOwedQuestion('ของแถมที่ยังไม่ได้ให้ลูกค้า')).toBe(true)
    expect(isOwedQuestion('ยังไม่ได้แจกของแถมใครบ้าง')).toBe(true)
    expect(isOwedQuestion('โปรมีของแถมอะไร')).toBe(false)
  })
  it('คำถามยี่ห้อคู่แข่ง', () => {
    for (const q of ['ลูกค้าเปรียบเทียบกับยี่ห้ออะไรบ่อยสุด', 'คู่แข่งหลักคือใคร', 'เสียลูกค้าให้ยี่ห้อไหน', 'ลูกค้าไปซื้อยี่ห้อไหน']) expect(parseOpsSpec(normalizeQuery(q))).toEqual({ kind: 'rivalbrands' })
    expect(isRivalBrandQuestion('คู่แข่งมีโปรอะไร')).toBe(false)
    expect(normalizeQuery('สมชายคือใคร')).toBe('ข้อมูลสมชาย')
  })
  it('นับยี่ห้อคู่แข่ง ไม่นับยี่ห้อที่ร้านขาย', () => {
    expect(brandOf('Haval H6')).toBe('GWM'); expect(brandOf('โตโยต้า บางใหญ่')).toBe('Toyota')
    const r = rivalBrandsAnswer({
      docs: [{ category: 'rival_quote', createdAt: '2026-12-01', rival: { brand: 'BYD', model: 'Sealion 6' } }, { category: 'rival_quote', createdAt: '2026-11-01', rival: { brand: 'BYD' } }, { category: 'rival_quote', createdAt: '2026-12-02', rival: { brand: 'Deepal' } }],
      bookings: [{ brand: 'DEEPAL', model: 'S07', status: 'ส่งมอบแล้ว' }, { status: 'ถอนจอง', cancelDate: '2026-12-10', cancelCompetitor: 'Toyota Yaris' }],
      customers: [{ isLost: true, lostAt: '2026-12-05', lostReason: 'ไปซื้อ MG4 ถูกกว่า' }, { isLost: true, lostAt: '2026-01-05', lostReason: 'ซื้อ Honda' }],
    }, { today: '2026-12-25' })
    expect(r.n).toBe(3)
    expect(r.text).toContain('1. BYD — 2 ครั้ง (ใบเสนอ 2)')
    expect(r.text).not.toContain('Deepal'); expect(r.text).not.toContain('Honda')
    expect(r.text).toContain('Toyota — 1 ครั้ง (ถอนจองไป 1)')
  })
})
