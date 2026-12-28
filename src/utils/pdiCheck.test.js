import { describe, it, expect } from 'vitest'
import { PDI_ITEMS, readItems, pdiSummary, afterPass } from './pdiCheck.js'
describe('ตรวจรถก่อนส่งมอบ', () => {
  it('รหัสข้อไม่ซ้ำกัน และอ่านใบเก่าได้', () => {
    expect(new Set(PDI_ITEMS.map(i => i.key)).size).toBe(27)
    const old = btoa(unescape(encodeURIComponent('กระจกหน้า-หลัง ไม่มีรอยแตก'))).slice(0, 20)
    expect(readItems({ checks: { [old]: 'pass' } })).toEqual({ '0-1': 'pass' })
  })
  it('ผ่านได้เมื่อตรวจครบและไม่มีข้อที่ไม่ผ่าน', () => {
    const all = Object.fromEntries(PDI_ITEMS.map(i => [i.key, 'pass']))
    expect(pdiSummary(all).ok).toBe(true); expect(pdiSummary({ ...all, '1-3': 'na' }).ok).toBe(true)
    expect(pdiSummary({ ...all, '1-3': 'fail' }).bad[0].label).toBe('กระจกไฟฟ้า ครบทุกบาน'); expect(pdiSummary({}).left).toHaveLength(27)
  })
  it('ไม่ปล่อยรถที่จองแล้วกลับมาขาย', () => { expect(afterPass({ status: 'pdi' })).toBe('available'); expect(afterPass({ status: 'reserved' })).toBe(''); expect(afterPass({ status: 'pdi', hold: { customer: 'ก' } })).toBe('reserved') })
})
