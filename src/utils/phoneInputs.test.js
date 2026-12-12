import { describe, it, expect } from 'vitest'
import { looksLikePhoneInput as f } from './phoneInputs.js'
describe('v1.0.2151 phone inputs get numeric keyboard', () => {
  it('detects phone fields by placeholder or id', () => {
    expect(f({ placeholder: '08x-xxx-xxxx' })).toBe(true)
    expect(f({ placeholder: '0XX-XXX-XXXX' })).toBe(true)
    expect(f({ id: 'qt-phone' })).toBe(true)
    expect(f({ id: 'custPhone' })).toBe(true)
    expect(f({ name: 'tel' })).toBe(true)
  })
  it('leaves other fields alone', () => {
    expect(f({ placeholder: '0812345678 หรือ @lineid' })).toBe(false)
    expect(f({ placeholder: 'ชื่อลูกค้า' })).toBe(false)
    expect(f({ type: 'number', placeholder: '0' })).toBe(false)
    expect(f({ id: 'qt-phone', inputmode: 'numeric' })).toBe(false)
    expect(f({ id: 'telescope' })).toBe(false)
    expect(f({ placeholder: '08:00' })).toBe(false)
  })
})
