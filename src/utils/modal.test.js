import { describe, it, expect } from 'vitest'
import { plusTitle } from './modal.js'

describe('plusTitle', () => {
  it('turns a leading ➕ into the white plus badge', () => {
    expect(plusTitle('➕ จองใหม่')).toBe('<span class="mt-plus" aria-hidden="true">+</span>จองใหม่')
    expect(plusTitle('➕️ เพิ่ม')).toContain('mt-plus')
    expect(plusTitle('+ สร้างใบเสนอราคา')).toBe('<span class="mt-plus" aria-hidden="true">+</span>สร้างใบเสนอราคา')
    expect(plusTitle('+5 คะแนน')).toBe('+5 คะแนน')
  })
  it('leaves other titles alone', () => {
    expect(plusTitle('📝 แก้ไข ➕')).toBe('📝 แก้ไข ➕')
    expect(plusTitle(undefined)).toBe('')
  })
})
