import { describe, it, expect } from 'vitest'
import { parseDocReply, defaultSavePlan, finDocSaid } from './docReader.js'
const mk = (rc, customer) => parseDocReply(JSON.stringify({ category: 'receipt', title: 'ใบเสร็จ', summary: 's', receipt: rc, customer }), { shop: 'ดีพอล บางบัวทอง' })
describe('v1.0.2866 ใบเสร็จที่ร้านออกให้ลูกค้า', () => {
  it('เข้าแฟ้มลูกค้า ไม่ใช่ค่าใช้จ่าย', () => {
    const r = mk({ vendor: 'บ. รถดี จำกัด', amount: 10000, date: '2026-12-20', what: 'เงินจอง S07', toCustomer: true }, { name: 'นายสมชาย ใจดี' })
    expect(r.category).toBe('customer_doc'); expect(r.receipt).toBeNull(); expect(r.customer.docTypes).toEqual(['ใบเสร็จจากโชว์รูม'])
    expect(r.keyPoints[0]).toContain('10,000 บาท วันที่ 20/12/2569'); expect(defaultSavePlan(r).customer).toBe(true)
  })
  it('ชื่อร้านเรา แม้ AI ไม่ติ๊ก', () => expect(mk({ vendor: 'ดีพอล บางบัวทอง', amount: 5 }, { name: 'เอ' }).category).toBe('customer_doc'))
  it('ใบเสร็จน้ำมัน/ไม่มีชื่อลูกค้า = ค่าใช้จ่ายเหมือนเดิม', () => {
    expect(mk({ vendor: 'ปตท', amount: 900 }, null).category).toBe('receipt'); expect(mk({ vendor: 'x', amount: 9, toCustomer: true }, null).receipt.amount).toBe(9)
  })
  it('ไม่ติ๊กเอกสารไฟแนนซ์', () => expect(finDocSaid({ docTypes: ['ใบเสร็จจากโชว์รูม'] })).toBeFalsy())
})
