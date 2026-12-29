import { it, expect } from 'vitest'
import { parsePlan, mergePlan } from './planImport.js'
it('อ่านตารางจาก AI: รวมระยะซ้ำ ทิ้งแถวเสีย ไม่เติมราคา', () => {
  const r = parsePlan('```json\n{"steps":[{"km":"20,000","months":12,"items":["ตรวจเบรก"]},{"km":10000,"items":[{"name":"เปลี่ยนน้ำมันเครื่อง","part":"1,200"}]},{"km":10000,"months":6,"items":["ตรวจลมยาง","เปลี่ยนน้ำมันเครื่อง"]},{"items":["x"]},{"km":5000,"items":[]}]}\n```')
  expect(r.map(s => [s.intervalKm, s.intervalMonths, s.items.length])).toEqual([[10000, 6, 2], [20000, 12, 1]])
  expect(r[0].items[0]).toEqual({ name: 'เปลี่ยนน้ำมันเครื่อง', partPrice: 1200, laborPrice: 0 })
  expect(r[1].items[0].partPrice).toBe(0)
  expect(parsePlan('อ่านไม่ได้')).toEqual([])
})
it('ระยะที่มีอยู่แล้ว ราคาของร้านไม่หาย', () => {
  const [a, b] = mergePlan(parsePlan({ steps: [{ km: 10000, items: ['ตรวจลมยาง', 'ตรวจเบรก'] }, { km: 20000, items: ['ตรวจเบรก'] }] }), [{ id: 'x', intervalKm: 10000, intervalMonths: 6, items: [{ name: 'ตรวจลมยาง', partPrice: 0, laborPrice: 100 }, 'ล้างแอร์'] }])
  expect(a.id).toBe('x'); expect(a.added).toBe(1); expect(a.intervalMonths).toBe(6)
  expect(a.items.map(i => i.name)).toEqual(['ตรวจลมยาง', 'ล้างแอร์', 'ตรวจเบรก']); expect(a.items[0].laborPrice).toBe(100)
  expect(b.id).toBeUndefined()
})
