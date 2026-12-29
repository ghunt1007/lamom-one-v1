import { describe, it, expect } from 'vitest'
import { notifFilters } from './notifScope.js'

describe('notifFilters (v1.0.1003)', () => {
  it('เจ้าของ/แอดมินเห็นทั้งหมด', () => {
    expect(notifFilters({ uid: 'u1' }, 'owner')).toEqual([])
    expect(notifFilters({ uid: 'u1', role: 'admin' }, null)).toEqual([])
  })
  it('คนอื่นเห็นเฉพาะของตัวเอง', () => {
    expect(notifFilters({ uid: 'u2' }, 'sales')).toEqual([['userId', '==', 'u2']])
    expect(notifFilters({ uid: 'u3', role: 'manager' }, null)).toEqual([['userId', '==', 'u3']])
  })
  it('ยังไม่ล็อกอิน = null', () => {
    expect(notifFilters(null, null)).toBeNull()
  })
})

import { mineOrGeneral } from './notifScope.js'
describe('mineOrGeneral', () => {
  it('keeps general notifications and my own copies only', () => {
    const rows = [{ id: 1 }, { id: 2, userId: 'me' }, { id: 3, userId: 'fin1' }, { id: 4, userId: '' }]
    expect(mineOrGeneral(rows, { uid: 'me' }).map(r => r.id)).toEqual([1, 2, 4])
  })
})

import { dropMuted, setMuted } from './notifScope.js'
describe('ปิดเรื่องที่ไม่อยากเห็น (v1.0.3312)', () => {
  const rows = [{ id: 1, type: 'lead' }, { id: 2, type: 'finance' }, { id: 3, type: 'finance', apprRef: 'x/1' }, { id: 4, type: 'handoff' }]
  it('คำขออนุมัติยังขึ้นเสมอ', () => expect(dropMuted(rows, ['finance']).map(r => r.id)).toEqual([1, 3, 4]))
  it('มีผลเฉพาะเจ้าของบัญชี', () => { setMuted('me', ['lead', 'xx']); expect(mineOrGeneral(rows, { uid: 'me' }).map(r => r.id)).toEqual([2, 3, 4]); expect(mineOrGeneral(rows, { uid: 'you' })).toHaveLength(4); setMuted('') })
})
