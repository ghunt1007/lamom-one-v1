import { describe, it, expect } from 'vitest'
import { skillGrid } from './skillGrid.js'
describe('ตารางทักษะ', () => {
  it('ใช้พนักงานจริง จับคู่ของเดิมตามชื่อ และบอกทักษะที่คนทำได้น้อย', () => {
    const g = skillGrid({ staff: [{ id: 'a', firstName: 'เอก', lastName: 'ใจดี' }, { id: 'b', firstName: 'บี' }, { id: 'c', firstName: 'ซี', status: 'resigned' }], records: [{ id: 'r1', name: 'เอก  ใจดี', skills: { x: 4, y: 3 } }, { id: 'r2', name: 'คนเก่า', skills: { x: 4 } }], skills: [{ id: 'x', name: 'เช็คระยะ' }, { id: 'y', name: 'ปิดการขาย' }, { id: 'z', name: 'ใหม่' }] })
    expect(g.people.map(p => [p.name, p.docId, !!p.old])).toEqual([['เอก ใจดี', 'r1', false], ['บี', '', false], ['คนเก่า', 'r2', true]])
    expect(g.risk.map(c => c.id)).toEqual(['x', 'y']); expect(g.unrated).toBe(1); expect(g.cols[0].teach).toBe(1)
  })
})
