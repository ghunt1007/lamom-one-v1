// (v1.0.2819) หน้าที่เคยโชว์/นับรายการที่ลบแล้ว ต้องโหลดผ่าน listLive หรือกรอง deleted เอง
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
const P = 'crm/FollowUp crm/TestDrive dms/TradeIn dms/DeliveryNote dms/DeliveryCalendar dms/DmsDashboard dms/ColorMatrix hr/Leave hr/ShiftSchedule hr/KpiManagement hr/HrDashboard hr/PayrollDetail finance/Refund analytics/SellerDeliveries TvDisplay ai/DocReader'.split(' ')
describe('หน้าเหล่านี้ต้องไม่โหลดรายการที่ลบแล้ว', () => {
  it.each(P)('%s', p => {
    const s = fs.readFileSync(`src/pages/${p}.js`, 'utf8')
    const raw = s.split('\n').filter(l => /\blistDocs\(/.test(l) && !/^\s*\/\//.test(l) && !/ต้องรู้ว่าใครถูกลบ|deleted/.test(l))
    expect(raw).toEqual([])
    expect(s).toMatch(/listLive/)
  })
})
