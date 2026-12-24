import { describe, it, expect } from 'vitest'
import { leaveOverlap, overlapText } from './leaveOverlap.js'

const L = [
  { id: 'a', staff: 'เอ', dept: 'ฝ่ายขาย', from: '2026-12-28', to: '2026-12-30', status: 'pending' },
  { id: 'b', staff: 'บี', dept: 'ฝ่ายขาย', from: '2026-12-29', to: '2026-12-29', status: 'approved' },
  { id: 'c', staff: 'ซี', dept: 'ฝ่ายบริการ', from: '2026-12-29', status: 'approved' },
  { id: 'd', staff: 'ดี', dept: 'ฝ่ายขาย', from: '2026-12-31', to: '2027-01-02', status: 'approved' },
  { id: 'e', staff: 'อี', dept: 'ฝ่ายขาย', from: '2026-12-29', status: 'rejected' },
  { id: 'f', staff: 'บี', dept: 'ฝ่ายขาย', from: '2026-12-30', status: 'pending' },
]
describe('leaveOverlap', () => {
  it('lists same-dept people off on overlapping days, once each', () => {
    const r = leaveOverlap(L[0], L)
    expect(r.map(x => x.name)).toEqual(['บี'])
  })
  it('ignores other depts, rejected and non-overlapping', () => {
    expect(leaveOverlap({ id: 'x', staff: 'เอฟ', dept: 'ฝ่ายขาย', from: '2027-01-01', status: 'pending' }, L).map(x => x.name)).toEqual(['ดี'])
    expect(leaveOverlap({ id: 'x', staff: 'เอฟ', dept: 'ฝ่ายบริการ', from: '2026-12-29', status: 'pending' }, L).map(x => x.name)).toEqual(['ซี'])
  })
  it('no dept → compares everyone', () => {
    expect(leaveOverlap({ id: 'x', staff: 'เอฟ', from: '2026-12-29' }, L).length).toBe(3)
  })
  it('text', () => {
    expect(overlapText([{ name: 'บี', status: 'approved' }, { name: 'เอ', status: 'pending' }], 'ฝ่ายขาย')).toBe('👥 ช่วงนี้ฝ่ายขายลาอยู่แล้ว 2 คน: บี, เอ (รออนุมัติ)')
    expect(overlapText([])).toBe('')
  })
})
