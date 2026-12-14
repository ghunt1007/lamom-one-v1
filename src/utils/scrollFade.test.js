import { describe, it, expect } from 'vitest'
import { fadeSides } from './scrollFade.js'
describe('fadeSides', () => {
  it('no overflow → no fade', () => expect(fadeSides(0, 300, 302)).toEqual([false, false]))
  it('at start → fade right only', () => expect(fadeSides(0, 300, 600)).toEqual([false, true]))
  it('middle → both', () => expect(fadeSides(100, 300, 600)).toEqual([true, true]))
  it('at end → fade left only', () => expect(fadeSides(300, 300, 600)).toEqual([true, false]))
})

import { isWrappedGroup } from './scrollFade.js'
describe('isWrappedGroup (v1.0.2414)', () => {
  it('กลุ่มปุ่มที่ตกไปบรรทัดใหม่ = true', () => {
    expect(isWrappedGroup({ top: 60 }, { bottom: 50 }, 4)).toBe(true)
  })
  it('อยู่บรรทัดเดียวกัน / ปุ่มเดียว / ไม่มีพี่น้อง = false', () => {
    expect(isWrappedGroup({ top: 10 }, { bottom: 50 }, 4)).toBe(false)
    expect(isWrappedGroup({ top: 60 }, { bottom: 50 }, 1)).toBe(false)
    expect(isWrappedGroup({ top: 60 }, undefined, 3)).toBe(false)
  })
})
