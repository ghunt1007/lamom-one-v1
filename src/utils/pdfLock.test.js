import { describe, it, expect } from 'vitest'
import { isEncryptedPdf, passwordGuesses, lineText, openLocked, readLockedPdf } from './pdfLock.js'
const b = s => new TextEncoder().encode(s)
describe('pdfLock (v1.0.2764)', () => {
  it('spots encrypted files only', () => {
    expect(isEncryptedPdf(b('%PDF-1.7 trailer << /Encrypt 5 0 R >>'))).toBe(true)
    expect(isEncryptedPdf(b('%PDF-1.7 trailer << /Root 1 0 R >>'))).toBe(false)
    expect(isEncryptedPdf(b('/EncryptMetadata false'))).toBe(false)
  })
  it('birthday passwords in any style and either calendar', () => {
    expect(passwordGuesses('12/05/2530')).toEqual(['12/05/2530', '12052530', '12051987'])
    expect(passwordGuesses(' 12051987 ')).toContain('12052530')
    expect(passwordGuesses('1234')).toEqual(['1234'])
  })
  it('keeps table rows together', () => {
    const t = (str, x, y) => ({ str, transform: [1, 0, 0, 1, x, y] })
    expect(lineText([t('45,000', 300, 700), t('ยอดเข้า', 72, 701), t('หัวเรื่อง', 72, 780), t(' ', 1, 1)])).toBe('หัวเรื่อง\nยอดเข้า  45,000')
  })
  const page = { getTextContent: async () => ({ items: [{ str: 'x', transform: [1, 0, 0, 1, 0, 0] }] }) }
  const lib = pw => ({ getDocument: ({ password }) => ({ promise: password === pw ? Promise.resolve({ numPages: 2, getPage: async () => page }) : Promise.reject(Object.assign(new Error('pw'), { name: 'PasswordException' })) }) })
  it('asks again when wrong, then remembers the password for the next file', async () => {
    const known = new Set(), asked = []
    const ask = async w => { asked.push(w); return asked.length === 1 ? 'nope' : '12/05/2530' }
    const o = { known, ask, lib: lib('12051987'), render: async () => 'AAAA' }
    const r = await readLockedPdf(b('x').buffer, o)
    expect(r).toMatchObject({ pages: 2, cut: false }); expect(r.files.length).toBe(2); expect(asked).toEqual([false, true])
    await readLockedPdf(b('x').buffer, o); expect(asked.length).toBe(2)
  })
  it('cancel → clear message; broken file → real error', async () => {
    await expect(readLockedPdf(b('x').buffer, { ask: async () => null, lib: lib('z') })).rejects.toThrow('ล็อกรหัส')
    await expect(openLocked({ getDocument: () => ({ promise: Promise.reject(new Error('Invalid PDF')) }) }, b('x'))).rejects.toThrow('Invalid')
  })
})
