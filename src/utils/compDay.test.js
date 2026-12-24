import { describe, it, expect } from 'vitest'
import { compDayList } from './leavePolicy.js'

describe('compDayList (v1.0.3077)', () => {
  const H = [
    { date: '2027-04-13', name: 'วันสงกรานต์', type: 'national' }, // อังคาร
    { date: '2027-05-01', name: 'วันแรงงาน', type: 'national' }, // เสาร์
    { date: '2027-05-02', name: 'งานบูธ', type: 'special' }, // อาทิตย์
    { date: '2027-06-06', name: 'วันหยุดฝ่ายบริการ', type: 'company', departments: ['ฝ่ายบริการ'] }, // อาทิตย์
  ]
  const S = [
    { firstName: 'เอ', lastName: 'หนึ่ง', dept: 'ฝ่ายขาย', weeklyOff: [2] },
    { firstName: 'บี', lastName: 'สอง', dept: 'ฝ่ายบริการ', weeklyOff: [0, 6] },
    { firstName: 'ซี', lastName: 'สาม', dept: 'ฝ่ายขาย', weeklyOff: [0] },
    { firstName: 'ดี', lastName: 'สี่', dept: 'ฝ่ายขาย' },
    { firstName: 'อี', lastName: 'ห้า', dept: 'ฝ่ายขาย', weeklyOff: [6], status: 'inactive' },
  ]
  it('lists holidays on each person weekly day off, by dept', () => {
    expect(compDayList(H, 2027, S)).toEqual([
      { date: '2027-04-13', name: 'วันสงกรานต์', staff: ['เอ หนึ่ง'] },
      { date: '2027-05-01', name: 'วันแรงงาน', staff: ['บี สอง'] },
      { date: '2027-06-06', name: 'วันหยุดฝ่ายบริการ', staff: ['บี สอง'] },
    ])
  })
  it('other year → empty', () => { expect(compDayList(H, 2026, S)).toEqual([]) })
})
