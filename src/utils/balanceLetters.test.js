import { describe, it, expect } from 'vitest'
import { debtorLetters, vendorLetters, letterHtml } from './balanceLetters.js'
describe('หนังสือยืนยันยอด', () => {
  it('รวมลูกค้าคนเดียวกันเป็นฉบับเดียว ไม่นับที่จ่ายหรือตัดหนี้แล้ว', () => {
    const l = debtorLetters([{ customer: 'คุณเอ', phone: '0811111111', amount: 100, status: 'current', type: 'ค่าซ่อม' }, { customer: 'บี', phone: '', amount: 900, status: 'overdue30' }, { customer: 'เอ', phone: '081-111-1111', amount: 50.5, status: 'overdue90' }, { customer: 'ซี', amount: 5, status: 'paid' }, { customer: 'ดี', amount: 5, status: 'written' }])
    expect(l.map(x => [x.who, x.list.length, x.total])).toEqual([['บี', 1, 900], ['คุณเอ', 2, 150.5]])
  })
  it('รวมบิลของผู้ขายรายเดียวกัน และกันโค้ดในชื่อ', () => {
    const l = vendorLetters([{ who: 'ร้าน <b>', no: '1', amt: 10, po: { billDate: '2026-12-01' } }, { who: 'ร้าน <b>', no: '2', amt: 20, po: {} }])
    expect(l).toHaveLength(1); expect(l[0].total).toBe(30)
    const h = letterHtml(l[0], { side: 'weOwe', date: '2026-12-31', esc: s => String(s).replace(/</g, '&lt;') })
    expect(h).toContain('31/12/2569'); expect(h).toContain('30.00 บาท'); expect(h).toContain('ร้าน &lt;b>')
  })
})
