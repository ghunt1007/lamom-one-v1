import { describe, it, expect } from 'vitest'
import { withScore, addPeople, courseState, byPerson } from './courseBook.js'
import { photoRows } from './carPhotos.js'
describe('อบรม', () => {
  it('คะแนนตัดสินผ่านไม่ผ่านตามเกณฑ์', () => { expect(withScore({ name: 'ก', status: 'enrolled' }, '80', 80).status).toBe('completed'); expect(withScore({ name: 'ก', status: 'enrolled' }, 79, 80).status).toBe('failed'); expect(withScore({ status: 'enrolled' }, 90, null).status).toBe('enrolled') })
  it('ไม่ลงชื่อซ้ำ', () => expect(addPeople([{ name: 'ก' }], [{ staffId: '1', name: 'ก' }, { staffId: '2', name: 'ข' }]).map(p => p.name)).toEqual(['ก', 'ข']))
  it('เรียนจบแล้วยังไม่ลงผล', () => {
    const c = { id: 'c', title: 'x', startDate: '2026-12-01', enrolled: [{ name: 'ก', status: 'enrolled' }, { name: 'ข', status: 'completed' }] }
    expect(courseState(c, '2026-12-29')).toMatchObject({ when: 'past', pending: 1, passed: 1, needResult: true }); expect(byPerson([c], '2026-12-29').map(p => [p.name, p.passed, p.items[0].late])).toEqual([['ก', 0, true], ['ข', 1, false]])
  })
})
describe('รูปรถ', () => {
  it('จับคู่รถในสต็อกด้วยรหัสหรือเลขถัง และไม่ทิ้งรูปเก่าที่หารถไม่เจอ', () => {
    const r = photoRows([{ id: 'v1', model: 'S05', vin: 'aa1' }, { id: 'v2', model: 'S07' }], [{ id: 'd1', vin: 'AA1', photoUrls: { 'หน้าตรง': 'u' } }, { id: 'd2', vin: 'ZZ', model: 'เก่า', photoUrls: { 'หน้าตรง': 'z' } }])
    expect(r.map(x => [x.name, x.id, x.n, x.inStock])).toEqual([['S05', 'd1', 1, true], ['S07', '', 0, true], ['เก่า', 'd2', 1, false]]); expect(r[0].next).toBe('หน้าเฉียงซ้าย')
  })
})
