import { describe, it, expect } from 'vitest'
import { isZeroNumberField } from './zeroSelect.js'
const inp = (o) => ({ tagName: 'INPUT', type: 'number', value: '0', readOnly: false, disabled: false, ...o })
describe('isZeroNumberField', () => {
  it('number field holding 0', () => { expect(isZeroNumberField(inp())).toBe(true); expect(isZeroNumberField(inp({ value: '0.00' }))).toBe(true) })
  it('not for real values / text / readonly', () => {
    expect(isZeroNumberField(inp({ value: '900000' }))).toBe(false)
    expect(isZeroNumberField(inp({ type: 'text' }))).toBe(false)
    expect(isZeroNumberField(inp({ type: 'text', inputMode: 'numeric' }))).toBe(true)
    expect(isZeroNumberField(inp({ readOnly: true }))).toBe(false)
  })
})
