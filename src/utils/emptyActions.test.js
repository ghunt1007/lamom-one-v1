import { describe, it, expect } from 'vitest'
import { isCreateLabel } from './emptyActions.js'

describe('isCreateLabel', () => {
  it('accepts create-style hero buttons', () => {
    expect(isCreateLabel('+ สร้างใบเสนอราคา')).toBe(true)
    expect(isCreateLabel('➕ เพิ่มลูกค้า')).toBe(true)
    expect(isCreateLabel('📅 นัดทดลองขับ')).toBe(true)
    expect(isCreateLabel(' จองใหม่ ')).toBe(true)
  })
  it('rejects other actions', () => {
    expect(isCreateLabel('💾 บันทึก')).toBe(false)
    expect(isCreateLabel('ส่งออก')).toBe(false)
    expect(isCreateLabel('')).toBe(false)
  })
})
