import { describe, it, expect, vi } from 'vitest'
vi.mock('../../core/router.js', () => ({ navigate: () => {} }))
vi.mock('../../core/permissions.js', () => ({ getModuleForPath: () => null, hasModuleAccess: () => true, loadRolePermissions: async () => ({}) }))
import { bottomItemsFor } from './BottomNav.js'
describe('v1.0.1794 bottom nav ตามตำแหน่ง', () => {
  it('owner/finance ได้ปุ่มศูนย์บัญชาการ เซลส์ได้ลูกค้า', () => {
    expect(bottomItemsFor('owner').map(i => i.label)).toEqual(['งานวันนี้', 'ศูนย์', 'สร้างใหม่', 'จองรถ', 'เมนู'])
    expect(bottomItemsFor('finance')[1].path).toBe('/crm/command')
    expect(bottomItemsFor('sales')[1].path).toBe('/crm/customers')
  })
})
