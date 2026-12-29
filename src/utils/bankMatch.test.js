import { describe, it, expect } from 'vitest'
import { newBankRows, suggestMatches } from './bankMatch.js'

const t = (id, date, amount, desc = '', x = {}) => ({ id, date, amount, desc, matched: null, ...x })
const b = (id, kind, amount, date, x = {}) => ({ id, kind, amount, date, desc: id, ...x })

describe('newBankRows', () => {
  const file = [t('', '2026-12-01', 500, 'โอนเข้า'), t('', '2026-12-01', 500, 'โอนเข้า'), t('', '2026-12-02', -30, 'ค่าธรรมเนียม')]
  it('ไฟล์เดิมซ้ำทั้งไฟล์ ไม่เพิ่มอะไร', () => expect(newBankRows(file, file)).toEqual({ fresh: [], dup: 3 }))
  it('ยอดเหมือนกันสองแถวในไฟล์ใหม่เป็นคนละรายการ', () => expect(newBankRows(file, []).fresh).toHaveLength(3))
  it('ในระบบมีแค่แถวเดียว เพิ่มอีกแถว', () => expect(newBankRows(file, [file[0]])).toMatchObject({ dup: 1, fresh: { length: 2 } }))
  it('แถวที่ลบไปแล้วไม่กันการนำเข้า', () => expect(newBankRows([file[2]], [{ ...file[2], deleted: true }]).dup).toBe(0))
})

describe('suggestMatches', () => {
  it('ยอดเดียว วันใกล้กัน มั่นใจ พร้อมเหตุผล', () => {
    const r = suggestMatches([t('a', '2026-12-02', 1500.5)], [b('p', 'pay', 1500.5, '2026-12-01')])
    expect(r.sure[0].why).toEqual(['ยอดตรง', 'ห่าง 1 วัน'])
  })
  it('ต่างสตางค์เดียวก็ไม่จับ', () => expect(suggestMatches([t('a', '2026-12-02', 1500.51)], [b('p', 'pay', 1500.5, '2026-12-02')])).toEqual({ sure: [], unsure: [] }))
  it('เงินเข้าไม่จับกับเงินออก', () => expect(suggestMatches([t('a', '2026-12-02', 900)], [b('p', 'po', -900, '2026-12-02')]).unsure).toEqual([]))
  it('ยอดเดียวกันสองใบแยกไม่ออก ไม่เดา', () => {
    const r = suggestMatches([t('a', '2026-12-02', 5000)], [b('p1', 'pay', 5000, '2026-12-02'), b('p2', 'pay', 5000, '2026-12-02')])
    expect(r.sure).toEqual([]); expect(r.unsure[0].options).toHaveLength(2)
  })
  it('ยอดเดียวกันสองใบ แต่ชื่อในรายการบอกได้ อีกคู่จึงเหลือคู่เดียว', () => {
    const r = suggestMatches([t('a', '2026-12-02', 5000, 'รับโอนจาก นาย สมชาย ใ'), t('c', '2026-12-02', 5000, 'รับโอน')],
      [b('p1', 'pay', 5000, '2026-12-02', { name: 'นายสมชาย ใจดี' }), b('p2', 'pay', 5000, '2026-12-02', { name: 'วิภา' })])
    expect(r.sure.map(x => x.t.id + x.b.id)).toEqual(['ap1', 'cp2'])
  })
  it('ใบแจ้งหนี้เก่าที่ยอดบังเอิญตรง ให้คนเลือกเอง', () => {
    const r = suggestMatches([t('a', '2026-12-20', 10000)], [b('i', 'invoice', 10000, '2026-10-01', { no: 'INV-2026-0009' })])
    expect(r.sure).toEqual([]); expect(r.unsure[0].options[0].b.id).toBe('i')
  })
  it('เลขใบแจ้งหนี้อยู่ในรายการ มั่นใจแม้ห่างหลายวัน', () => expect(suggestMatches([t('a', '2026-12-20', 10000, 'INV-2026-0009')], [b('i', 'invoice', 10000, '2026-10-01', { no: 'INV-2026-0009' })]).sure).toHaveLength(1))
  it('เงินเข้าก่อนวันออกใบแจ้งหนี้นาน ไม่ใช่ใบนี้', () => expect(suggestMatches([t('a', '2026-09-01', 10000)], [b('i', 'invoice', 10000, '2026-10-01')]).unsure).toEqual([]))
  it('ใช้ไปแล้วไม่เสนอซ้ำ', () => expect(suggestMatches([t('z', '2026-12-02', 5000, '', { matched: 'p1' }), t('a', '2026-12-02', 5000)], [b('p1', 'pay', 5000, '2026-12-02')])).toEqual({ sure: [], unsure: [] }))
})
