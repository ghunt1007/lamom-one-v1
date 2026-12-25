import { describe, it, expect } from 'vitest'
import { isFormerSeller } from './formerStaff.js'
describe('isFormerSeller (v1.0.3089)', () => {
  const S = [
    { firstName: 'สมศรี', lastName: 'ออกแล้ว', nickname: 'ศรี', status: 'inactive' },
    { firstName: 'มานะ', lastName: 'อยู่', nickname: 'นะ' },
    { firstName: 'ต้น', lastName: 'ก', status: 'inactive' },
    { firstName: 'ต้น', lastName: 'ข' },
  ]
  it('blocks only names that match nobody active', () => {
    expect(isFormerSeller('สมศรี ออกแล้ว', S)).toBe(true)
    expect(isFormerSeller('ศรี', S)).toBe(true)
    expect(isFormerSeller('คุณสมศรี', S)).toBe(true)
    expect(isFormerSeller('มานะ', S)).toBe(false)
    expect(isFormerSeller('ต้น', S)).toBe(false)
    expect(isFormerSeller('ไม่รู้จัก', S)).toBe(false)
    expect(isFormerSeller('', S)).toBe(false)
  })
})
