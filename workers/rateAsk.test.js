// (v1.0.2597) ขอคะแนนหลังรับรถทาง LINE
import { describe, it, expect, vi } from 'vitest'
import { pickRateAsks, runRateAsk, rateAskText } from './rateAsk.js'
import { normalizeInboxAuto } from './inboxAuto.js'

const U = 'U0123456789abcdef0123'
const base = { id: 'b1', status: 'ส่งมอบแล้ว', custName: 'คุณวิภา สุขใจ', brand: 'DEEPAL', model: 'S07', actualDeliveryDate: '2026-12-17', lineUserId: U, shareToken: 'ABCDEFGHJKLMNPQRSTUVWX' }

describe('rate ask (v1.0.2597)', () => {
  it('picks delivered 3–10 days, not rated/asked, LINE linked', () => {
    const r = pickRateAsks({ bookings: [base], today: '2026-12-21' })
    expect(r).toHaveLength(1); expect(r[0].text).toContain('track.html?t=ABCDEFGHJKLMNPQRSTUVWX'); expect(r[0].text).toContain('วิภา')
    for (const b of [{ ...base, actualDeliveryDate: '2026-12-20' }, { ...base, actualDeliveryDate: '2026-12-01' }, { ...base, rated: { score: 4 } }, { ...base, rateAskedAt: 'x' }, { ...base, lineUserId: '' }, { ...base, lineOptOut: true }, { ...base, status: 'รอส่งมอบ' }])
      expect(pickRateAsks({ bookings: [b], today: '2026-12-21' })).toHaveLength(0)
  })
  it('uses customer LINE + makes token when missing', () => {
    const r = pickRateAsks({ bookings: [{ ...base, lineUserId: '', shareToken: '', customerId: 'c1' }], customers: [{ id: 'c1', firstName: 'วิภา', lineUserId: U }], today: '2026-12-21', newToken: () => 'ZZZZZZZZZZZZZZZZZZZZZZ' })
    expect(r[0]).toMatchObject({ to: U, needToken: true, token: 'ZZZZZZZZZZZZZZZZZZZZZZ' })
  })
  it('run: off by default, marks before sending', async () => {
    expect(normalizeInboxAuto({}, {}).rateAskLine).toBe(false)
    const deps = { enabled: true, hour: 11, today: '2026-12-21', list: async col => col === 'bookings' ? [base] : [], pushLine: vi.fn(async () => true), mark: vi.fn(async () => true) }
    expect(await runRateAsk(deps)).toEqual({ sent: 1, failed: 0 })
    expect(deps.mark.mock.calls[0][1].rateAskedAt).toBeTruthy()
    expect(await runRateAsk({ ...deps, hour: 10 })).toMatchObject({ skipped: 'hour' })
    const d2 = { ...deps, mark: vi.fn(async () => false), pushLine: vi.fn() }
    await runRateAsk(d2); expect(d2.pushLine).not.toHaveBeenCalled()
  })
  it('text without name', () => { expect(rateAskText({ model: 'S07' }, 'https://x')).toMatch(/^สวัสดีครับ ใช้ S07/) })
})
