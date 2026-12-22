import { describe, it, expect } from 'vitest'
import { mergeFresh, readFresh } from './freshEdit.js'

const snap = { finStatus: 'รอผล', notes: 'เดิม', price: 100 }
const opened = { finStatus: 'รอผล', notes: 'เดิม', price: 100, vin: '' }

describe('mergeFresh (v1.0.2766)', () => {
  it('untouched fields take the newest value, typed fields win', () => {
    const live = { finStatus: 'อนุมัติ', notes: 'คนอื่นแก้', price: 100 }
    const r = mergeFresh({ snap, opened, data: { ...opened, notes: 'ฉันแก้' }, live })
    expect(r.data).toMatchObject({ finStatus: 'อนุมัติ', notes: 'ฉันแก้', price: 100 })
    expect(r.kept).toEqual(['finStatus'])
  })
  it('nothing changed elsewhere → data as typed', () => {
    expect(mergeFresh({ snap, opened, data: { ...opened, price: 200 }, live: { ...snap } })).toEqual({ data: { ...opened, price: 200 }, kept: [] })
  })
  it('form default for an empty field is not treated as an outside change', () => {
    expect(mergeFresh({ snap: {}, opened: { d: 'วันนี้' }, data: { d: 'วันนี้' }, live: {} }).data.d).toBe('วันนี้')
  })
  it('no live record → unchanged', () => { expect(mergeFresh({ snap, opened, data: opened, live: null }).kept).toEqual([]) })
})
describe('readFresh', () => {
  it('gives up when slow or failing', async () => {
    expect(await readFresh(() => new Promise(() => {}), 10)).toBe(null)
    expect(await readFresh(async () => { throw new Error('offline') })).toBe(null)
    expect(await readFresh(async () => ({ a: 1 }))).toEqual({ a: 1 })
  })
})
