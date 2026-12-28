import { describe, it, expect, vi } from 'vitest'
vi.mock('../core/store.js', () => ({ showToast: vi.fn() }))
import { showToast } from '../core/store.js'
import { needNum } from './numInput.js'
describe('v1.0.3271 needNum ไม่เติมเลขแทนคนกรอก', () => {
  const root = { querySelector: () => ({ value: root.v, focus() {} }), v: '' }, set = v => { root.v = v }
  it('ว่างหรือเกินช่วง = เตือนและคืน null', () => {
    set(''); expect(needNum('#x', 'คะแนน', { max: 100, root })).toBe(null)
    set('120'); expect(needNum('#x', 'คะแนน', { max: 100, root })).toBe(null)
    expect(showToast).toHaveBeenCalledTimes(2)
  })
  it('0 คือ 0 จริง', () => { set('0'); expect(needNum('#x', 'คะแนน', { root })).toBe(0) })
})
