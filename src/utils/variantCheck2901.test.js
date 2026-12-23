import { describe, it, expect } from 'vitest'
import { needsVariantCheck } from './variantCheck.js'
import { quoteRecordFromLine } from './quoteLineCmd.js'
import { VEHICLES as V } from '../data/vehicleList.js'
const q = { id: 'q', via: 'line', status: 'sent', brand: 'Deepal', model: 'S05', variant: 'BEV LITE' }
describe('v1.0.2901 ใบเสนอที่ควรเช็ครุ่นย่อย', () => {
  it('เตือนใบเก่าจาก LINE ที่เป็นรุ่นถูกสุด', () => expect(needsVariantCheck(q, V)).toBe(true))
  it.each([['รุ่นย่อยอื่น', { variant: 'BEV MAX' }], ['ออกจากฟอร์ม', { via: undefined }], ['จองแล้ว', { bookingId: 'b' }], ['ไม่เอา', { status: 'rejected' }], ['ลบแล้ว', { deleted: true }], ['ตรวจแล้ว', { variantOk: true }], ['มีรุ่นย่อยเดียว', { model: 'S07 (2026)', variant: 'New Standard (3C Charge)' }]])('ไม่เตือน: %s', (_, x) => expect(needsVariantCheck({ ...q, ...x }, V)).toBe(false))
  it('ใบใหม่จาก LINE ไม่ถูกเตือน', () => { const r = quoteRecordFromLine({ name: 'ก', v: V.find(v => v.id === 'DPL-S05B1'), rate: 2.5, today: '2026-12-23' }); expect(r.variantOk).toBe(true); expect(needsVariantCheck(r, V)).toBe(false) })
})
