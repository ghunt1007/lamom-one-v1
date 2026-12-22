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
    expect(viewedFollowText(Q, '2027-01-02')).not.toContain('โปรในใบเสนอนี้ถึง')
  })
  it('per reply', () => {
    expect(viewedFollowText({ ...Q, shareReply: { act: 'book' } }, '2026-12-21')).toContain('สนใจจอง')
    const v = viewedFollowText({ ...Q, shareReply: { act: 'visit', date: '2026-12-23', time: '14:00' } }, '2026-12-21')
    expect(v).toContain('23/12/2569 14:00 น.'); expect(v).not.toContain('โปร')
    expect(viewedFollowText({ ...Q, shareReply: { act: 'plan' } })).toContain('ทำใบเสนอ DEEPAL S07 ใหม่')
    expect(viewedFollowText({ customerName: 'ลูกค้า' })).toMatch(/^สวัสดีค่ะ\/ครับ\nเห็นใบเสนอราคา รถ/)
  })
})

import { quoteViewedText, quoteDateWarn } from './quoteShare.js'
describe('date warnings when customer opens (v1.0.2567)', () => {
  it('expired price / promo ending soon / nothing', () => {
    expect(quoteDateWarn({ validUntil: '2026-12-10' }, '2026-12-21')).toContain('หมดอายุแล้ว (10/12/2569)')
    expect(quoteDateWarn({ validUntil: '2027-01-30', promoUntil: '2026-12-23' }, '2026-12-21')).toContain('อีก 2 วัน')
    expect(quoteDateWarn({ validUntil: '2027-01-30', promoUntil: '2026-12-21' }, '2026-12-21')).toContain('(วันนี้)')
    expect(quoteDateWarn({ validUntil: '2027-01-30', promoUntil: '2027-01-10' }, '2026-12-21')).toBe('')
    expect(quoteDateWarn({ validUntil: '2026-12-10' }, '')).toBe('')
    expect(quoteViewedText({ customerName: 'วิภา', finalPrice: 1, validUntil: '2026-12-10' }, 1, '2026-12-21')).toContain('⚠️')
  })
  it('expired quote follow text offers a fresh price', () => {
    const t = viewedFollowText({ customerName: 'คุณวิภา', vehicleLabel: 'S07', validUntil: '2026-12-10' }, '2026-12-21')
    expect(t).toContain('ราคาในใบเดิมหมดอายุ'); expect(t).not.toContain('โปรในใบเสนอนี้ถึง')
  })
})

import { quoteLinkLift } from './quoteShare.js'
describe('link lift (v1.0.2577)', () => {
  it('compares close rate with/without link, needs 5 each', () => {
    const mk = (n, link, won) => Array.from({ length: n }, (_, i) => ({ status: i < won ? 'accepted' : 'sent', createdDate: '2026-12-10', ...(link ? { shareAt: '2026-12-10T01:00:00Z' } : {}) }))
    const r = quoteLinkLift([...mk(10, true, 4), ...mk(10, false, 1), { status: 'draft', createdDate: '2026-12-10' }, { status: 'sent', createdDate: '2026-10-01' }], '2026-12-21')
    expect(r.withLink).toEqual({ n: 10, pct: 40 }); expect(r.without).toEqual({ n: 10, pct: 10 })
    expect(r.text).toContain('ส่งลิงก์ทุกใบได้ผลกว่า')
    expect(quoteLinkLift([...mk(4, true, 1), ...mk(10, false, 1)], '2026-12-21')).toBeNull()
  })
})
