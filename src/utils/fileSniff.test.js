import { describe, it, expect } from 'vitest'
import { realKind } from './fileSniff.js'
import { zipEntries } from './docReader.js'
const b = s => Uint8Array.from(s, c => c.charCodeAt(0))
const utf16 = s => [...s].map(c => c + '\0').join('')

describe('realKind (v1.0.2765)', () => {
  it('trusts the content over the name', () => {
    expect(realKind('unknown', b('%PDF-1.7 ...')).kind).toBe('pdf')
    expect(realKind('pdf', b('\xff\xd8\xff\xe0 jpeg'))).toEqual({ kind: 'image', heic: false })
    expect(realKind('image', b('\0\0\0\x18ftypheic\0\0'))).toEqual({ kind: 'image', heic: true })
  })
  it('keeps mp4/m4a and text as they were', () => {
    expect(realKind('video', b('\0\0\0\x18ftypisom\0\0'))).toEqual({ kind: 'video' })
    expect(realKind('text', b('สวัสดี'.replace(/./g, 'a')))).toEqual({ kind: 'text' })
  })
  it('empty and password-locked Office files get a clear reason', () => {
    expect(realKind('pdf', new Uint8Array(0)).problem).toContain('ไฟล์ว่างเปล่า')
    expect(realKind('excel', b('\xd0\xcf\x11\xe0' + 'E'.repeat(20) + utf16('EncryptedPackage'))).problem).toContain('ล็อกรหัส')
    expect(realKind('excel', b('\xd0\xcf\x11\xe0 old workbook')).kind).toBe('xls')
  })
  it('broken zip keeps the original kind', () => { expect(realKind('excel', b('PK\x03\x04broken')).kind).toBe('excel') })
  it('password-locked zip says so', () => {
    const cd = new Uint8Array(47); cd.set(b('PK\x01\x02')); cd[8] = 1; cd[28] = 1; cd[46] = 97
    const end = new Uint8Array(22); end.set(b('PK\x05\x06')); end[8] = end[10] = 1; end[12] = 47
    expect(() => zipEntries(new Uint8Array([...cd, ...end]))).toThrow('ล็อกรหัส')
  })
})
