import { describe, it, expect } from 'vitest'
import { freelancePromoText } from './freelance.js'
import { customerPromoText } from './docReader.js'

describe('v1.0.3426 ข้อความโปรส่งฟรีแลนซ์', () => {
  it('ใช้เฉพาะโปรที่บอกลูกค้าได้ ไม่มีงบเซลส์ และตัดคำทักทายลูกค้า', () => {
    const progs = [{ type: 'brand', brand: 'DEEPAL', models: 'S07', amount: 50000, dateTo: '2026-12-31' }, { type: 'sales', amount: 9999, dateTo: '2026-12-31' }, { type: 'showroom', amount: 1000, dateTo: '2026-12-01' }]
    const t = freelancePromoText(customerPromoText(progs, { today: '2026-12-30' }))
    expect(t).toContain('📣 อัปเดตโปรสำหรับทีมฟรีแลนซ์'); expect(t).toContain('ส่วนลด 50,000 บาท')
    expect(t).not.toContain('9,999'); expect(t).not.toContain('1,000'); expect(t).not.toContain('สวัสดี')
    expect(freelancePromoText('')).toBe('')
  })
})
