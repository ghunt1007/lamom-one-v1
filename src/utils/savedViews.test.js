import { it, expect } from 'vitest'
import { cleanView, sameView, addView, MAX_VIEWS } from './savedViews.js'
it('ค่าว่างไม่นับ และลำดับช่องไม่มีผล', () => {
  expect(cleanView({ b: '', a: 1, c: false })).toEqual({ a: 1 })
  expect(sameView({ a: 1, b: 'x' }, { b: 'x', a: 1, c: '' })).toBe(true)
  expect(sameView({ a: 1 }, {})).toBe(false)
})
it('ไม่จำซ้ำ และเก็บไม่เกินจำนวน', () => {
  let l = addView([], 'ก', { a: 1 }); expect(addView(l, 'ข', { a: 1, z: '' })).toBe(l)
  for (let i = 2; i < 12; i++) l = addView(l, 'v' + i, { a: i })
  expect(l).toHaveLength(MAX_VIEWS); expect(l.at(-1).name).toBe('v11')
})
