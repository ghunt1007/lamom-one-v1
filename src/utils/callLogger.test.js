import { describe, it, expect, vi } from 'vitest'
vi.mock('../core/db.js', () => ({ createDoc: async () => 'x', updateDocData: async () => {} }))
vi.mock('../core/store.js', () => ({ getState: () => ({}), showToast: () => {} }))
vi.mock('../core/companyScope.js', () => ({ myEffectiveCompanyId: () => null }))
vi.mock('./modal.js', () => ({ openModal: () => ({}) }))
vi.mock('./customerContact.js', () => ({ touchCustomerContact: async () => true }))
vi.mock('./addFollowupModal.js', () => ({ offerNextFollowup: () => {} }))
const { callLogText, shouldAsk } = await import('./callLogger.js')
import { suggestNextDue } from './nextFollowup.js'

describe('callLogText', () => {
  it('no answer → not contacted, retry tomorrow', () => {
    const t = callLogText('noanswer')
    expect(t.contacted).toBe(false)
    expect(t.log).toBe('ไม่รับสาย')
    expect(suggestNextDue(t.nextHint, '2026-10-26').dueDate).toBe('2026-10-27')
  })
  it('not interested → skip next follow-up', () => {
    expect(suggestNextDue(callLogText('notinterested').nextHint, '2026-10-26').skip).toBe(true)
  })
  it('note is kept', () => {
    expect(callLogText('interested', 'นัดเสาร์นี้').log).toBe('คุยแล้ว สนใจ — นัดเสาร์นี้')
  })
})
describe('shouldAsk', () => {
  it('only after a real call', () => {
    expect(shouldAsk({ at: 0 }, 1000)).toBe(false)
    expect(shouldAsk({ at: 0 }, 60000)).toBe(true)
    expect(shouldAsk({ at: 0 }, 3 * 3600e3)).toBe(false)
    expect(shouldAsk(null, 60000)).toBe(false)
  })
})

import { afterCallMessage } from './callLogger.js'
describe('afterCallMessage (v1.0.2201)', () => {
  const c = { firstName: 'คุณทดสอบ', lastName: 'หนึ่ง', interestedModel: 'S07' }
  it('builds a LINE message per call result', () => {
    const t = afterCallMessage('interested', c, { seller: 'สมชาย', shop: 'ร้านทดสอบ' })
    expect(t.startsWith('สวัสดีครับคุณทดสอบ ')).toBe(true)
    expect(t).toContain('S07')
    expect(t).toContain('— สมชาย · ร้านทดสอบ')
    expect(afterCallMessage('noanswer', c, { seller: 'สมชาย', shop: 'ร้านทดสอบ' })).toContain('ผมสมชาย จาก ร้านทดสอบ โทรหาเรื่อง S07')
    expect(afterCallMessage('thinking', {}, {})).toContain('สวัสดีครับ ขอบคุณ')
    expect(afterCallMessage('notinterested', c)).toBe('')
  })
})
