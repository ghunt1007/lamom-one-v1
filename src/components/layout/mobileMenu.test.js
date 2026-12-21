import { describe, it, expect, vi } from 'vitest'
vi.mock('../../core/router.js', () => ({ navigate: () => {} }))
vi.mock('../../core/permissions.js', () => ({ getModuleForPath: p => ({ key: p.split('/')[1] }), hasModuleAccess: () => true, loadRolePermissions: async () => ({}) }))
vi.mock('../../core/hierarchy.js', () => ({ isProgramOwner: () => false }))
import { quickCreateFor, allowedNav, searchMenu, initialOf, QUICK_CREATE } from './MobileMenu.js'
import { detectDevice } from '../../core/deviceMode.js'

describe('v1.0.2146 mobile layout', () => {
  it('detectDevice: phone width / landscape phone = mobile, desktop and tablet landscape = desktop', () => {
    expect(detectDevice({ width: 375, height: 800 })).toBe('mobile')
    expect(detectDevice({ width: 768, height: 1024, coarse: true })).toBe('mobile')
    expect(detectDevice({ width: 844, height: 390, coarse: true })).toBe('mobile')
    expect(detectDevice({ width: 1280, height: 800 })).toBe('desktop')
    expect(detectDevice({ width: 1024, height: 768, coarse: true })).toBe('desktop')
    expect(detectDevice({ width: 1000, height: 450, coarse: false })).toBe('desktop')
  })
  it('quick create filters by permission (path without query)', () => {
    const seen = []
    const list = quickCreateFor(p => { seen.push(p); return !p.startsWith('/finance') })
    expect(list.map(i => i.label)).not.toContain('ยื่นไฟแนนซ์')
    expect(list.map(i => i.label)).toContain('ลีดใหม่')
    expect(QUICK_CREATE.length).toBe(10)
  })
  it('allowedNav removes duplicates and forbidden, searchMenu finds Thai words', () => {
    const nav = [{ group: 'A', items: [{ label: 'จองรถ', path: '/crm/bookings' }, { label: 'ลับ', path: '/x' }] }, { group: 'B', items: [{ label: 'จองรถ 2', path: '/crm/bookings' }] }]
    const ok = allowedNav(nav, p => p !== '/x')
    expect(ok).toEqual([{ group: 'A', items: [{ label: 'จองรถ', path: '/crm/bookings' }] }])
    expect(searchMenu(ok, 'จอง').map(i => i.path)).toEqual(['/crm/bookings'])
    expect(searchMenu(ok, '  ')).toEqual([])
  })
  it('initialOf skips Thai leading vowels', () => {
    expect(initialOf('เจ้าของ ทดสอบ')).toBe('จ')
    expect(initialOf('golf')).toBe('G')
    expect(initialOf('')).toBe('?')
  })
  it('v1.0.2159 install how-to by device', async () => {
    const { installHowTo } = await import('../../core/deviceMode.js')
    expect(installHowTo('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')[2]).toContain('หน้าจอโฮม')
    expect(installHowTo('Mozilla/5.0 (Linux; Android 14)')[2]).toContain('ติดตั้งแอป')
    expect(installHowTo('Windows NT 10.0').length).toBe(3)
  })
})
