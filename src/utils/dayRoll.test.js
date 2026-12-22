import { describe, it, expect, vi } from 'vitest'
import { makeDayRoll, hasDraft } from './dayRoll.js'
describe('day roll (v1.0.2798)', () => {
  const mk = () => { const s = { d: '2026-12-23', busy: false, vis: true, p: '/crm/my-day' }; const refresh = vi.fn(); return { s, refresh, tick: makeDayRoll({ refresh, today: () => s.d, busy: () => s.busy, visible: () => s.vis, path: () => s.p }) } }
  it('refreshes once after the day changes', () => {
    const { s, refresh, tick } = mk()
    tick(); expect(refresh).not.toHaveBeenCalled()
    s.d = '2026-12-24'; expect(tick()).toBe(true); tick(); expect(refresh).toHaveBeenCalledTimes(1)
  })
  it('waits while busy, hidden or reading documents, then refreshes', () => {
    const { s, refresh, tick } = mk()
    s.d = '2026-12-24'
    s.busy = true; tick(); s.busy = false; s.vis = false; tick(); s.vis = true; s.p = '/ai/doc-reader'; tick()
    expect(refresh).not.toHaveBeenCalled()
    s.p = '/crm/followup'; tick(); expect(refresh).toHaveBeenCalledTimes(1)
  })
  it('hasDraft sees typed text only', () => {
    const doc = els => ({ getElementById: () => ({ querySelectorAll: () => els }) })
    expect(hasDraft(doc([{ type: 'date', value: '2026-12-23', defaultValue: '2026-12-23' }]))).toBe(false)
    expect(hasDraft(doc([{ type: 'text', value: 'จด', defaultValue: '' }]))).toBe(true)
    expect(hasDraft({ getElementById: () => null })).toBe(false)
  })
})
