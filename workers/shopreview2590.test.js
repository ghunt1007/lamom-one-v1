// (v1.0.2590) shopInfo อ่านลิงก์รีวิว Google จาก company_profile
import { describe, it, expect, beforeEach } from 'vitest'
import { shopInfo, isReviewUrl, __resetShopPhoneCache } from './leadIntake.js'

describe('shop review url (v1.0.2590)', () => {
  beforeEach(() => __resetShopPhoneCache())
  it('validates https only', () => {
    expect(isReviewUrl('https://g.page/r/abc/review')).toBe(true)
    expect(isReviewUrl('http://g.page/x')).toBe(false)
    expect(isReviewUrl('javascript:alert(1)')).toBe(false)
    expect(isReviewUrl('https://g.page/"><script>')).toBe(false)
  })
  it('shopInfo returns reviewUrl', async () => {
    const f = async () => ({ ok: true, json: async () => ({ documents: [{ fields: { nameTh: { stringValue: 'โชว์รูม' }, phone: { stringValue: '021234567' }, reviewUrl: { stringValue: 'https://g.page/r/abc/review' } } }] }) })
    const r = await shopInfo({ FIREBASE_PROJECT_ID: 'p' }, 'tok', f, 1000)
    expect(r.reviewUrl).toBe('https://g.page/r/abc/review')
    expect((await shopInfo({ FIREBASE_PROJECT_ID: 'p' }, 'tok', f, 2000)).reviewUrl).toBe('https://g.page/r/abc/review')
  })
})
