import { describe, it, expect } from 'vitest'
import { planAppFills, appFillRows, appFillSummary, sheetRowsForBookings } from './sheetReconcile.js'
const b = (n, x = {}) => ({ id: 'b' + n, bookingNo: 'BK-' + n, custName: 'ทดสอบ ' + n, status: 'รอรถ', bookingDate: '2026-12-01', ...x })
const sheet = list => sheetRowsForBookings(list).map((r, i) => ({ ...r, __row: i + 2 }))
describe('แอปมีข้อมูล แต่ Sheet ยังว่าง', () => {
  it('บอกแถว ช่อง ค่า เฉพาะช่องที่ Sheet ว่าง', () => {
    const f = planAppFills(sheet([b(1, { vin: 'OLD' }), b(2)]), [b(1, { vin: 'NEW' }), b(2, { whitePlate: '1กข 1234', approveDate: '2026-12-20', dmsBooked: 'N', chargerGiven: 'Y', marginLeft: 500, nid: '1' })])
    expect(f).toHaveLength(1); expect(f[0].row).toBe(3)
    expect(f[0].cells).toEqual([{ h: 'วันที่ผ่าน', v: '20/12/2569' }, { h: 'ให้สายชาร์จ', v: 'Y' }, { h: 'ป้ายขาว', v: '1กข 1234' }])
    expect(appFillRows(f)).toHaveLength(3); expect(appFillSummary(f)).toContain('ป้ายขาว 1')
  })
  it('ใบถอนแล้วเสนอเฉพาะเรื่องถอน/คืนเงิน · ใบที่ลบแล้วหรือไม่มีในแอปข้าม', () => {
    const f = planAppFills(sheet([b(1), b(2), b(3)]), [b(1, { status: 'ถอนจอง', vin: 'V', cancelReason: 'เปลี่ยนใจ' }), b(2, { deleted: true, vin: 'V' })])
    expect(f.map(x => x.cells.map(c => c.h))).toEqual([['เหตุผลที่ถอนจอง']])
  })
})
