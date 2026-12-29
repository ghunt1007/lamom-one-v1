import { describe, it, expect } from 'vitest'
import { changed, wasSaved, pick, put, keepable, snap } from './formKeep.js'

describe('เก็บฟอร์มที่พิมพ์ค้าง', () => {
  it('เก็บเฉพาะที่ต่างจากตอนเปิด และมากพอ', () => {
    expect(changed({ a: '', b: '1' }, { a: 'สมชาย', b: '1' })).toEqual({ a: 'สมชาย' })
    expect(changed({ a: '' }, { a: 'ก' })).toBe(null)
    expect(changed({ a: '' }, { a: '', x: 'ช่องใหม่ที่ไม่มีตอนเปิด' })).toBe(null)
  })
  it('บันทึกผ่านแล้วไม่เก็บ · บันทึกพังยังเก็บ', () => {
    expect(wasSaved({ start: 10, fail: 0 }, 5)).toBe(true)
    expect(wasSaved({ start: 10, fail: 12 }, 5)).toBe(false)
    expect(wasSaved({ start: 3, fail: 0 }, 5)).toBe(false)
  })
  it('หมดอายุ 2 ชั่วโมง เก็บไม่เกิน 5 ฟอร์ม คีย์เดิมทับกัน', () => {
    let l = []
    for (let i = 0; i < 7; i++) l = put(l, { key: 'k' + i, at: 1e9, vals: {} }, 1e9)
    expect(l.length).toBe(5)
    expect(put(l, { key: 'k6', at: 1e9 }, 1e9).filter(x => x.key === 'k6').length).toBe(1)
    expect(pick(l, 'k6', 1e9 + 1)).toBeTruthy()
    expect(pick(l, 'k6', 1e9 + 3 * 3600e3)).toBe(null)
  })
  it('ไม่เก็บรหัสผ่าน เลขบัตร และไฟล์', () => {
    const f = [{ type: 'password', id: 'a' }, { type: 'text', id: 'bf-nid' }, { type: 'file', id: 'x' }, { type: 'text', id: 'note', value: 'ก' }]
    expect(snap(f.filter(keepable))).toEqual({ '#note': 'ก' })
  })
})
