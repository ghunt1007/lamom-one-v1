import { it, expect } from 'vitest'
import { whyMoved } from './whyMoved.js'
const B = (s, m, price = 1) => ({ s, m, price })
it('แยกคนที่ดึงขึ้นกับคนที่ฉุดลง และส่วนต่างรวมตรง', () => {
  const r = whyMoved([B('ก', 'S07'), B('ก', 'S07'), B('ข', 'S07')], [B('ข', 'S07'), B('ข', 'S07'), B('ข', 'S07'), B('', 'S07')], undefined, { เซลส์: b => b.s, รุ่น: b => b.m })
  expect(r.diff).toBe(-1)
  expect(r.by).toHaveLength(1) // มีรุ่นเดียว ไม่บอกอะไร
  expect(r.by[0]).toEqual({ dim: 'เซลส์', up: [{ name: 'ก', now: 2, was: 0, d: 2 }], down: [{ name: 'ข', now: 1, was: 3, d: -2 }, { name: 'ไม่ระบุ', now: 0, was: 1, d: -1 }] })
})
it('ใช้มูลค่าแทนจำนวนได้ และไม่ต่างก็ไม่มีรายการ', () => {
  expect(whyMoved([B('ก', '', 500)], [B('ข', '', 200)], b => b.price, { เซลส์: b => b.s }).diff).toBe(300)
  expect(whyMoved([B('ก'), B('ข')], [B('ก'), B('ข')], undefined, { เซลส์: b => b.s }).by).toEqual([])
})
