import { describe, it, expect } from 'vitest'
import { getModuleForPath, SELF_PATHS } from '../core/permissions.js'
import { ALL_COLLECTIONS } from '../core/backup.js'

describe('v1.0.3323 หน้าที่เซลส์ต้องใช้เปิดได้', () => {
  it('คำนวณค่างวดกับคู่มือเปิดได้ทุกตำแหน่ง', () => {
    for (const p of ['/finance/loan-calc', '/quality/sop']) { expect(SELF_PATHS).toContain(p); expect(getModuleForPath(p)).toBe(null) }
  })
  it('งานดูแลลูกค้าเก่าเปิดได้ทั้งฝ่ายเจ้าของงานและเซลส์ หน้าอื่นยังล็อกตามเดิม', () => {
    expect(getModuleForPath('/service/reminders').key).toBe('service|sales')
    expect(getModuleForPath('/insurance/renewal').key).toBe('insurance|sales')
    expect(getModuleForPath('/service/jobs').key).toBe('service')
    expect(getModuleForPath('/finance/pl').key).toBe('finance')
    expect(getModuleForPath('/insurance/claims').key).toBe('insurance')
  })
  it('ยอดอ่านคลังความรู้อยู่ในสำรองข้อมูล', () => { expect(ALL_COLLECTIONS).toContain('kb_reads') })
})
