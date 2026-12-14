import { describe, it, expect } from 'vitest'
import { fadeSides } from './scrollFade.js'
describe('fadeSides', () => {
  it('no overflow → no fade', () => expect(fadeSides(0, 300, 302)).toEqual([false, false]))
  it('at start → fade right only', () => expect(fadeSides(0, 300, 600)).toEqual([false, true]))
  it('middle → both', () => expect(fadeSides(100, 300, 600)).toEqual([true, true]))
  it('at end → fade left only', () => expect(fadeSides(300, 300, 600)).toEqual([true, false]))
})
