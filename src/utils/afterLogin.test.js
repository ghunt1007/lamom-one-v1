import { describe, it, expect } from 'vitest'
import { safeAppPath } from './afterLogin.js'
describe('safeAppPath (v1.0.2225)', () => {
  it('keeps in-app paths only', () => {
    expect(safeAppPath('/crm/my-day?callq=1')).toBe('/crm/my-day?callq=1')
    expect(safeAppPath('//evil.example')).toBe('')
    expect(safeAppPath('https://evil.example')).toBe('')
    expect(safeAppPath('/login')).toBe('')
    expect(safeAppPath('/')).toBe('')
    expect(safeAppPath('')).toBe('')
  })
})
