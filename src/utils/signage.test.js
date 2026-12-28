import { describe, it, expect } from 'vitest'
import { screenSlides, slideSecs } from './signage.js'
const p = (id, x = {}) => ({ id, type: 'brand', title: 'โปรเดือนนี้', brand: 'DEEPAL', models: ['S07'], amount: 50000, dateFrom: '2026-12-01', dateTo: '2026-12-31', ...x })
const ids = (ps, ss = [], o = {}) => screenSlides(ps, ss, { today: '2026-12-29', ...o }).filter(s => s.active).map(s => s.id)
describe('จอโชว์รูม', () => {
  it('ขึ้นเฉพาะแคมเปญที่ลูกค้าได้และใช้ได้วันนี้', () => {
    expect(ids([p('a'), p('b', { dateTo: '2026-12-28' }), p('c', { type: 'margin' }), p('d', { type: 'sales' }), p('e', { status: 'draft' }), p('f', { dateFrom: '2027-01-01' })])).toEqual(['p:a'])
  })
  it('แคมเปญที่ไม่มีอะไรบอกลูกค้าไม่ขึ้น · ปิดเฉพาะอันได้', () => {
    expect(ids([p('a', { amount: 0 }), p('b')], [], { hidden: ['b'] })).toEqual([])
  })
  it('ป้ายทำเองหมดเขตแล้วหายเอง', () => {
    expect(ids([], [{ id: 'x', title: 'ก', active: true, until: '2026-12-28' }, { id: 'y', title: 'ข', active: true }, { id: 'z', title: 'ค', active: false }])).toEqual(['y'])
  })
  it('เวลาต่อป้ายไม่หลุดช่วง', () => expect([0, 'x', 1, 9, 999].map(d => slideSecs({ duration: d }))).toEqual([8, 8, 3, 9, 120]))
})
