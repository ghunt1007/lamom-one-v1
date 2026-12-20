// (v1.0.2560) ข้อความทักลูกค้าที่เปิดดู/กดตอบใบเสนอ
import { describe, it, expect } from 'vitest'
import { viewedFollowText } from './quoteShare.js'

const Q = { customerName: 'คุณวิภา สุขใจ', vehicleLabel: 'DEEPAL S07', promoUntil: '2026-12-31' }
describe('viewedFollowText', () => {
  it('viewed only: asks what to adjust + promo deadline', () => {
    const t = viewedFollowText(Q, '2026-12-21')
    expect(t).toContain('คุณวิภาค่ะ/ครับ'); expect(t).toContain('เห็นใบเสนอราคา DEEPAL S07'); expect(t).toContain('31/12/2569')
    expect(t).not.toContain('สุขใจ')
  })
  it('expired promo is not mentioned', () => {
    expect(viewedFollowText(Q, '2027-01-02')).not.toContain('โปร')
  })
  it('per reply', () => {
    expect(viewedFollowText({ ...Q, shareReply: { act: 'book' } }, '2026-12-21')).toContain('สนใจจอง')
    const v = viewedFollowText({ ...Q, shareReply: { act: 'visit', date: '2026-12-23', time: '14:00' } }, '2026-12-21')
    expect(v).toContain('23/12/2569 14:00 น.'); expect(v).not.toContain('โปร')
    expect(viewedFollowText({ ...Q, shareReply: { act: 'plan' } })).toContain('ทำใบเสนอ DEEPAL S07 ใหม่')
    expect(viewedFollowText({ customerName: 'ลูกค้า' })).toMatch(/^สวัสดีค่ะ\/ครับ\nเห็นใบเสนอราคา รถ/)
  })
})
