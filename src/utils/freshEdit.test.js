import { describe, it, expect } from 'vitest'
import { mergeFresh, readFresh, mergeText, mergeChecklist, undoPatch, onlyChanged } from './freshEdit.js'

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
describe('mergeText / mergeChecklist (v1.0.2767)', () => {
  it('keeps what both people added', () => {
    expect(mergeText('เดิม', 'เดิม\nของฉัน', 'เดิม\nของเขา')).toBe('เดิม\nของฉัน\nของเขา')
    expect(mergeText('', 'ของฉัน', 'ของเขา')).toBe('ของฉัน\nของเขา')
    expect(mergeText('เดิม', 'ของฉัน', 'เดิม')).toBe('ของฉัน')
    expect(mergeText('เดิม', 'ของฉัน', 'เขียนใหม่หมด')).toBe('ของฉัน')
  })
  it('works for the notes field of a full form', () => {
    const r = mergeFresh({ snap: { notes: 'ก' }, opened: { notes: 'ก' }, data: { notes: 'ก ข' }, live: { notes: 'ก\nค' } })
    expect(r.data.notes).toBe('ก ข\nค')
  })
  it('inspection items: mine where I tapped, theirs elsewhere', () => {
    const mk = (a, b) => ({ x: [{ text: 'ไฟ', status: a }, { text: 'ยาง', status: b }] })
    expect(mergeChecklist(mk('', ''), mk('pass', ''), mk('fail', 'pass'))).toEqual(mk('pass', 'pass'))
    expect(mergeChecklist(mk('', ''), mk('pass', ''), null)).toEqual(mk('pass', ''))
  })
})
describe('undoPatch (v1.0.2768)', () => {
  it('restores only what is still ours', () => {
    expect(undoPatch({ occupation: 'ค้าขาย', budget: 5 }, { occupation: '', budget: 3 }, { occupation: 'ข้าราชการ', budget: 5 })).toEqual({ budget: 3 })
    expect(undoPatch({ occupation: 'ค้าขาย' }, null, null)).toEqual({ occupation: '' })
  })
})

describe('onlyChanged เขียนเฉพาะช่องที่ต่างจากตอนเปิดฟอร์ม', () => {
  it('สถานะที่ไม่ได้แตะไม่ถูกเขียนทับ', () => expect(onlyChanged({ status: 'inprogress', labor: 700, bay: '', parts: [{ name: 'a' }] }, { status: 'inprogress', labor: 500, parts: [{ name: 'a' }] })).toEqual({ labor: 700 }))
  it('ล้างค่าได้ และค่าที่ฟอร์มเติมให้เองต้องเขียน', () => expect(onlyChanged({ note: '', status: 'refunded' }, { note: 'x', status: 'held' })).toEqual({ note: '', status: 'refunded' }))
})
