import { describe, it, expect } from 'vitest'
import { aiDocsHaveLines } from './finDocList.js'

describe('v1.0.2704 missing docs without a finance application', () => {
  const c = { id: 'c1', firstName: 'วิภา', occupation: 'พนักงานบริษัท' }
  const docs = [
    { category: 'customer_doc', status: 'saved', savedTo: { customerId: 'c1' }, title: 'บัตรประชาชน', summary: 'สำเนาบัตรประชาชน' },
    { category: 'customer_doc', status: 'saved', savedTo: { customerId: 'c1', other: 'สมชาย' }, title: 'สลิปเงินเดือน', summary: 'สลิปเงินเดือนผู้ค้ำ' },
    { category: 'customer_doc', status: 'read', savedTo: {}, title: 'ทะเบียนบ้าน' },
  ]
  it('lists have + missing, ignores guarantor and unsaved', () => {
    const l = aiDocsHaveLines(c, docs)
    expect(l[0]).toContain('1 ไฟล์'); expect(l[0]).toContain('✅ บัตรประชาชน')
    expect(l[1]).toMatch(/ยังขาด: .*สลิปเงินเดือน/)
  })
  it('nothing read → []', () => { expect(aiDocsHaveLines({ id: 'x' }, docs)).toEqual([]) })
})
