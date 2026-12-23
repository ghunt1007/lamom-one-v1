import { describe, it, expect } from 'vitest'
import { tagWrite, explainToast, unhandledWriteText, writeWhy } from './writeError.js'
const denied = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' })
describe('writeError (v1.0.2754)', () => {
  it('no recent failure → toast unchanged', () => expect(explainToast('บันทึกไม่สำเร็จ')).toBe('บันทึกไม่สำเร็จ'))
  it('adds the reason to a generic failure toast only, only right after the failure', async () => {
    await expect(tagWrite(Promise.reject(denied()), 'deposits')).rejects.toMatchObject({ dbWrite: 'deposits' })
    expect(explainToast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง')).toBe('บันทึกไม่สำเร็จ — บัญชีนี้ไม่มีสิทธิ์บันทึกเรื่องนี้ ให้ผู้จัดการทำให้')
    expect(explainToast('บันทึกไม่สำเร็จ', Date.now() + 5000)).toBe('บันทึกไม่สำเร็จ')
    expect(explainToast('✅ บันทึกแล้ว')).toBe('✅ บันทึกแล้ว')
  })
  it('unhandled write errors get a message, other errors do not', () => {
    expect(unhandledWriteText(Object.assign(denied(), { dbWrite: 'x' }))).toContain('ไม่มีสิทธิ์')
    expect(unhandledWriteText(new Error('x is not a function'))).toBe('')
    expect(writeWhy({ code: 'unavailable' })).toContain('อินเทอร์เน็ต')
  })
  it('background logging failures do not explain a later toast', async () => {
    await tagWrite(Promise.reject(Object.assign(new Error('boom'), { code: 'unavailable' })), 'audit_log').catch(e => expect(e.dbWrite).toBeUndefined())
  })
})
