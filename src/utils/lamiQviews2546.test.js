import { describe, it, expect, vi } from 'vitest'
const ago = h => new Date(Date.now() - h * 3600000).toISOString()
vi.mock('../core/db.js', () => ({ listDocs: vi.fn(async () => [
  { id: 'a', customerName: 'วิภา', vehicleLabel: 'S07', salesperson: 'สมศรี', status: 'sent', shareViews: 2, shareLastViewAt: ago(3) },
  { id: 'b', customerName: 'มานะ', salesperson: 'อื่น', status: 'sent', shareViews: 1, shareLastViewAt: ago(3) },
]) }))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [] }))
vi.mock('./managerRole.js', () => ({ isManagerRole: () => false }))
vi.mock('./myName.js', () => ({ myName: () => 'สมศรี' }))
import { loadQuoteViewsAnswer } from './lamiCommandCard.js'
import { isQuoteViewsQuestion, parseQuoteLinkCmd } from './quoteShare.js'

describe('LAMI ใครเปิดใบเสนอ (v1.0.2546)', () => {
  it('question detection', () => {
    expect(isQuoteViewsQuestion('ใครเปิดใบเสนอบ้าง')).toBe(true)
    expect(isQuoteViewsQuestion('มีลูกค้าเปิดดูใบเสนอราคาไหม')).toBe(true)
    expect(isQuoteViewsQuestion('ใบเสนอวิภา')).toBe(false)
    expect(parseQuoteLinkCmd('ลิ้งใบเสนอ คุณวิภา')).toEqual({ q: 'วิภา' })
    expect(parseQuoteLinkCmd('ใบเสนอวิภา')).toBe(null)
  })
  it('seller sees only own quotes', async () => {
    expect(await loadQuoteViewsAnswer('สวัสดี')).toBe(null)
    const r = await loadQuoteViewsAnswer('ใครเปิดใบเสนอบ้าง')
    expect(r.text).toContain('ยังไม่จอง 1 ราย'); expect(r.text).toContain('1. วิภา (S07) · เปิดดู 2 ครั้ง'); expect(r.text).not.toContain('มานะ')
  })
})
