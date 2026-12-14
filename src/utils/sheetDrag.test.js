import { describe, it, expect } from 'vitest'
import { shouldClose, CLOSE_PX } from './sheetDrag.js'

describe('sheetDrag.shouldClose', () => {
  it('closes after a long pull down', () => { expect(shouldClose(CLOSE_PX, 600)).toBe(true) })
  it('closes after a quick flick', () => { expect(shouldClose(50, 60)).toBe(true) })
  it('stays open for small or slow pulls and upward moves', () => {
    expect(shouldClose(30, 40)).toBe(false)
    expect(shouldClose(60, 500)).toBe(false)
    expect(shouldClose(-120, 100)).toBe(false)
    expect(shouldClose(0, 0)).toBe(false)
  })
})
