import { describe, it, expect } from 'vitest'
import { accountStop, withKicked, liveSessions, dormantUsers, securityChecks } from './accountGuard.js'
const now = Date.parse('2026-12-29T00:00:00Z'), ago = d => new Date(now - d * 864e5).toISOString()
describe('accountGuard', () => {
  it('ออกเมื่อถูกระงับ หมดอายุ หรือถูกสั่งออกเฉพาะเครื่องนั้น', () => {
    expect(accountStop({ active: true }, 's1', now)).toBe('')
    expect(accountStop({ active: false }, 's1', now)).toContain('ระงับ')
    expect(accountStop({ accessExpiresAt: ago(1) }, '', now)).toContain('หมดอายุ')
    expect(accountStop({ accessExpiresAt: { toDate: () => new Date(now + 1e6) } }, '', now)).toBe('')
    expect(accountStop({ kickedSessions: ['s1'] }, 's1', now)).toContain('ออกจากระบบ')
    expect(accountStop({ kickedSessions: ['s1'] }, 's2', now)).toBe('')
    expect(accountStop({ kickedSessions: ['s1'] }, null, now)).toBe('')
  })
  it('เก็บรหัสที่สั่งออกไม่ซ้ำ ไม่เกิน 50', () => {
    expect(withKicked({ kickedSessions: ['a', 'b'] }, ['b', 'c'])).toEqual(['b', 'c', 'a'])
    expect(withKicked({ kickedSessions: Array.from({ length: 80 }, (_, i) => 'x' + i) }, ['n'])).toHaveLength(50)
  })
  it('เครื่องเดียวกันรวมเป็นแถวเดียว ที่ออกแล้วไม่นับ', () => {
    const r = liveSessions([{ id: '1', uid: 'u', device: 'A', ip: 'x', lastActive: ago(3) }, { id: '2', uid: 'u', device: 'A', ip: 'x', lastActive: ago(1) }, { id: '3', uid: 'u', device: 'B', endedAt: ago(1) }, { id: '4', uid: 'u', device: 'C', deleted: true }])
    expect(r).toHaveLength(1); expect(r[0].id).toBe('2'); expect(r[0].ids).toEqual(['2', '1'])
  })
  it('ไม่มีประวัติเข้า = ไม่รู้ ไม่นับว่าทิ้งไว้', () => {
    const d = dormantUsers([{ id: 'a' }, { id: 'b' }, { id: 'c', active: false }], [{ uid: 'a', lastActive: ago(90) }, { uid: 'c', lastActive: ago(90) }], now)
    expect(d.map(x => x.id)).toEqual(['a'])
    const c = securityChecks({ users: [{ id: 'a', role: 'owner', displayName: 'ก' }, { id: 'p', role: 'pending' }], left: null, dormant: d }, now)
    expect(c.filter(x => x.bad)).toHaveLength(2)
    expect(c.some(x => x.title.includes('พ้นสภาพ'))).toBe(false)
  })
})
