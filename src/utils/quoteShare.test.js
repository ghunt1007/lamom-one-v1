import { describe, it, expect } from 'vitest'
import { newShareToken, validShareToken, quoteShareUrl, publicQuote, shouldNotifyView, quoteViewedText, quoteReplyText, quoteViewBadge, quoteShareMessage, quoteShareClosed } from './quoteShare.js'

const Q = { customerName: 'คุณวิภา ทดสอบ', phone: '0812345678', vehicleLabel: 'DEEPAL S07', brand: 'DEEPAL', model: 'S07', basePrice: 1199000, regFee: 5000, discount: 50000, finalPrice: 1154000, downPayment: 200000, monthlyPayment: 18500, term: 60, rate: 2.49, financeCo: 'KBank', notes: 'ภายใน: ลูกค้าต่อราคาเก่ง', salesperson: 'สมชาย ใจดี', createdDate: '2026-12-20', validUntil: '2027-01-19', accessories: [{ name: 'ฟิล์ม', price: 9000, free: false }, { name: 'พรม', price: 1500, free: true }, 'A001'], status: 'sent' }

describe('quote share link (v1.0.2544)', () => {
  it('makes unguessable tokens and urls', () => {
    const a = newShareToken(), b = newShareToken()
    expect(a).toHaveLength(22); expect(a).not.toBe(b); expect(validShareToken(a)).toBe(true)
    expect(validShareToken('abc')).toBe(false); expect(validShareToken('a/b' + 'x'.repeat(20))).toBe(false)
    expect(quoteShareUrl('ABCDEFGHJKLMNPQRSTUVWX')).toBe('https://lamom-one.pages.dev/quote.html?t=ABCDEFGHJKLMNPQRSTUVWX')
  })
  it('public data has only what the customer should see', () => {
    const p = publicQuote(Q, { shop: { name: 'โชว์รูมเอ', tel: '021234567' }, today: '2026-12-21' })
    const all = JSON.stringify(p)
    expect(all).not.toContain('0812345678'); expect(all).not.toContain('ทดสอบ'); expect(all).not.toContain('ภายใน')
    expect(p.name).toBe('วิภา'); expect(p.sales).toBe('สมชาย')
    expect(p.acc).toEqual([{ name: 'ฟิล์ม', price: 9000 }]); expect(p.free).toEqual(['พรม'])
    expect(p.total).toBe(1154000); expect(p.monthly).toBe(18500); expect(p.rate).toBe(2.49)
    // 1199000 + 5000 + 9000 - 50000 = 1163000 → ลดเพิ่ม 9000
    expect(p.extra).toBe(-9000)
    expect(p.tel).toBe('021234567'); expect(p.expired).toBe(false); expect(p.validThru).toBe('2027-01-19')
    expect(publicQuote({ ...Q, validUntil: '2026-12-01' }, { today: '2026-12-21' }).expired).toBe(true)
    expect(publicQuote({ ...Q, monthlyPayment: 0 }).monthly).toBeUndefined()
  })
  it('notifies seller on first view then every 3 hours', () => {
    const now = Date.parse('2026-12-21T03:00:00Z')
    expect(shouldNotifyView({}, now)).toBe(true)
    expect(shouldNotifyView({ shareNotifiedAt: '2026-12-21T01:00:00Z' }, now)).toBe(false)
    expect(shouldNotifyView({ shareNotifiedAt: '2026-12-20T23:00:00Z' }, now)).toBe(true)
  })
  it('texts for seller and badge', () => {
    expect(quoteViewedText(Q, 2)).toContain('คุณวิภา ทดสอบ เปิดดูใบเสนอราคา DEEPAL S07 อยู่ตอนนี้ (ครั้งที่ 2)')
    expect(quoteViewedText(Q, 1)).toContain('0812345678')
    expect(quoteReplyText(Q, 'book')).toContain('กด "อยากจอง"')
    expect(quoteReplyText(Q, 'think')).toContain('ติดเรื่องอะไร')
    expect(quoteReplyText(Q, 'hack')).toBe('')
    expect(quoteViewBadge({})).toBe('')
    expect(quoteViewBadge({ shareViews: 3, shareLastViewAt: '2026-12-21T02:05:00Z', shareReply: { act: 'visit' } })).toBe('👀 ลูกค้าเปิดดู 3 ครั้ง · ล่าสุด 21/12 09:05 · 🙋 ลูกค้ากด "ขอนัดดูรถ/ทดลองขับ"')
    expect(quoteShareMessage(Q, 'https://x/q')).toContain('คุณวิภาค่ะ/ครับ ใบเสนอราคา DEEPAL S07')
    expect(quoteShareClosed({ status: 'cancelled' })).toBe(true); expect(quoteShareClosed({ status: 'rejected' })).toBe(false)
  })
})

import { quoteLinkWeekLine } from './quoteShare.js'
describe('weekly quote link line (v1.0.2550)', () => {
  it('counts links sent in 7 days', () => {
    const now = Date.parse('2026-12-21T02:00:00Z'), d = n => new Date(now - n * 864e5).toISOString()
    expect(quoteLinkWeekLine([], now)).toBe(null)
    expect(quoteLinkWeekLine([{ shareAt: d(1), shareViews: 2, shareReply: { act: 'book' }, status: 'accepted' }, { shareAt: d(2), shareViews: 1, shareReply: { act: 'visit' } }, { shareAt: d(3) }, { shareAt: d(3), shareViews: 1 }, { shareAt: d(10), shareViews: 5 }], now))
      .toBe('🔗 ลิงก์ใบเสนอ 7 วัน: ส่ง 4 ใบ · ลูกค้าเปิดดู 3 (75%) · กด อยากจอง 1 · ขอนัดดูรถ/ทดลองขับ 1 · ตกลง/จองแล้ว 1')
  })
})

import { quoteDocsInfo } from './quoteShare.js'
describe('quoteDocsInfo (v1.0.2635)', () => {
  const fin = { monthlyPayment: 15000, term: 60 }
  it('finance quote → lists for every occupation; occ from customer', () => {
    const d = quoteDocsInfo(fin, { occupation: 'เกษตรกร', phone: '0811111111' })
    expect(d.occ).toBe('เกษตรกร')
    expect(d.lists['เกษตรกร']).toContain('ทะเบียนเกษตรกร หรือเอกสารสิทธิ์ที่ดิน')
    expect(Object.keys(d.lists).length).toBe(5)
    expect(JSON.stringify(d)).not.toContain('0811111111')
  })
  it('cash / booked quote → null; unknown occupation → ""', () => {
    expect(quoteDocsInfo({ monthlyPayment: 0, term: 0 })).toBe(null)
    expect(quoteDocsInfo({ ...fin, bookingId: 'b1' })).toBe(null)
    expect(quoteDocsInfo(fin, { occupation: 'นักบินอวกาศ' }).occ).toBe('')
  })
})
