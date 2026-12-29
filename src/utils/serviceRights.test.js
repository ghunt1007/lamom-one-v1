import { describe, it, expect } from 'vitest'
import { rightsOf, useRight, rightEnds, rightFromPackage, rightStats, rightLeft } from './serviceRights.js'
const T = '2026-12-29', R = (o = {}) => ({ id: 'r', name: 'เช็กระยะฟรี', total: 3, used: [], plate: '1กก 1234', phone: '0812345678', ...o })
describe('สิทธิ์บริการของลูกค้า', () => {
  it('จับคู่ตามทะเบียนก่อน แล้วค่อยเบอร์', () => {
    expect(rightsOf({ plate: '1กก1234' }, [R()])).toHaveLength(1)
    expect(rightsOf({ plate: '2ขข 99', phone: '0812345678' }, [R()])).toHaveLength(0)
    expect(rightsOf({ plate: '2ขข 99', phone: '081-234-5678' }, [R({ plate: '' })])).toHaveLength(1)
    expect(rightsOf({ phone: '' }, [R({ plate: '', phone: '' })])).toHaveLength(0)
    expect(rightsOf({ plate: '1กก 1234' }, [R({ deleted: true })])).toHaveLength(0)
  })
  it('ใช้สิทธิ์ ครบ หมดอายุ และไม่ใช้ซ้ำใบงานเดิม', () => {
    const { patch } = useRight(R(), { today: T, jobId: 'j1', jobNo: 'JC-1' }), r = R(patch)
    expect(rightLeft(r)).toBe(2); expect(useRight(r, { today: T, jobId: 'j1' }).bad).toContain('ไปแล้ว'); expect(useRight(r, { today: T, jobId: 'j2' }).patch.used).toHaveLength(2)
    expect(useRight(R({ total: 1, used: [{}] }), { today: T }).bad).toContain('ครบ'); expect(useRight(R({ expires: '2026-12-28' }), { today: T }).bad).toContain('หมดอายุ'); expect(useRight(R({ expires: T }), { today: T }).bad).toBeUndefined()
  })
  it('วันหมดอายุ และสิทธิ์จากแพ็กเกจ', () => {
    expect(rightEnds('2026-12-29', 24)).toBe('2028-12-29'); expect(rightEnds('2026-08-31', 6)).toBe('2027-02-28'); expect(rightEnds(T, null)).toBe('')
    expect(rightFromPackage({ id: 'p', name: 'x', price: 9 }, {}, T)).toBe(null)
    expect(rightFromPackage({ id: 'p', name: 'x', price: 6000, uses: 4, months: 12 }, { plate: 'ก 1' }, T)).toMatchObject({ total: 4, expires: '2027-12-29', from: 'sold', plate: 'ก 1' })
  })
  it('สรุป', () => {
    expect(rightStats([R({ from: 'sold', price: 6000, used: [{}], expires: '2027-01-15' }), R({ expires: '2026-01-01' }), R({ from: 'gift' })], T)).toMatchObject({ live: 2, left: 5, lost: 3, owed: 4000, soon: [{ expires: '2027-01-15' }] })
  })
})
