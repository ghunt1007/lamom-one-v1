import { describe, it, expect } from 'vitest'
import { markReferralClaim } from './leadIntake.js'
import { openClaims } from '../src/utils/freelance.js'

describe('v1.0.3417 ฟรีแลนซ์ส่งชื่อลูกค้าเดิม', () => {
  it('จดรหัสที่ส่งมาไว้ที่ลูกค้าเดิม ไม่แตะ referralCode', async () => {
    let call = null
    await markReferralClaim({ FIREBASE_PROJECT_ID: 'p' }, 't', 'c1', { code: 'FABCDE', name: 'เอ' }, '2026-12-30T01:00:00.000Z', async (u, o) => { call = { u, o }; return { ok: true } })
    expect(call.u).toContain('/customers/c1?'); expect(call.u).toContain('referralClaimCode'); expect(call.u).not.toContain('fieldPaths=referralCode&')
    const f = JSON.parse(call.o.body).fields
    expect(f.referralClaimCode.stringValue).toBe('FABCDE'); expect(f.referralClaimName.stringValue).toBe('เอ')
    expect(f.referralCode).toBeUndefined()
  })
  it('แสดงเฉพาะที่ยังไม่ได้ตัดสิน', () => {
    expect(openClaims([
      { id: 1, referralClaimCode: 'FA' }, { id: 2, referralClaimCode: 'FA', referralCode: 'fa' },
      { id: 3, referralClaimCode: '' }, { id: 4, referralClaimCode: 'FB', referralCode: 'R1' }, { id: 5, referralClaimCode: 'FC', deleted: true },
    ]).map(c => c.id)).toEqual([1, 4])
  })
})
