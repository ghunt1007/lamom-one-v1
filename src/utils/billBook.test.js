import { describe, it, expect } from 'vitest'
import { hasBill, sameBill, billRows, fileHash } from './billBook.js'
import { spendItems } from './moneyReview.js'
const raw = { claims: [
  { id: 'a', status: 'approved', date: '2026-12-02', amount: 500, desc: 'น้ำมัน', staffName: 'วิภา', billHash: 'h1', billUrl: 'https://x/a.jpg' },
  { id: 'b', status: 'pending', date: '2026-12-03', amount: 700, desc: 'ป้าย' },
  { id: 'c', status: 'paid', date: '2026-12-20', amount: 90, desc: 'ทางด่วน' },
  { id: 'd', status: 'paid', date: '2026-11-20', amount: 90, desc: 'ทางด่วน' }] }
describe('billBook', () => {
  it('รูปเดิมใช้เบิกอีกใบ รู้ทัน แต่ไม่เตือนใบตัวเอง', () => {
    const all = spendItems(raw)
    expect(sameBill('h1', '', all).id).toBe('a')
    expect(sameBill('h1', 'a', all)).toBeNull()
    expect(sameBill('', '', all)).toBeNull()
    expect(sameBill('h1', '', spendItems({ claims: [{ ...raw.claims[0], status: 'rejected' }] }))).toBeNull()
  })
  it('รายจ่ายของเดือน ใบไม่มีรูปขึ้นก่อน ไม่นับที่รออนุมัติ', () => expect(billRows(raw, '2026-12').map(r => r.id)).toEqual(['c', 'a']))
  it('เปิดเฉพาะลิงก์จริง', () => { expect(hasBill({ billUrl: 'https://x' })).toBe(true); expect(hasBill({ billUrl: 'javascript:1' })).toBe(false) })
  it('ไฟล์เดียวกันลายนิ้วมือเท่ากัน', async () => {
    const f = t => new Blob([t]), h = await fileHash(f('a'))
    expect(h).toHaveLength(32); expect(await fileHash(f('a'))).toBe(h); expect(await fileHash(f('b'))).not.toBe(h)
  })
})
