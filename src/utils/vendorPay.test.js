import { describe, it, expect } from 'vitest'
import { accBad, accLog, accWarnings, accLine } from './vendorPay.js'
import { vendorRows } from './vendorBook.js'
const V = { key: 'ก', name: 'บริษัท ก จำกัด', payBank: 'กสิกรไทย', payAccNo: '012-3-45678-9', payAccName: 'บจก. ก', orders: [] }
describe('บัญชีรับเงินของผู้ขาย', () => {
  it('ตรวจที่กรอก', () => {
    expect(accBad({})).toBe(''); expect(accBad({ payAccNo: '0123456789' })).toContain('ธนาคาร'); expect(accBad({ payBank: 'x', payAccNo: '123', payAccName: 'a' })).toContain('หลัก'); expect(accBad(V)).toBe('')
    expect(accLine(V)).toBe('กสิกรไทย 012-3-45678-9 บจก. ก'); expect(accLine({})).toBe('')
  })
  it('เปลี่ยนเลขบัญชีเก็บประวัติแค่ 4 ตัวท้าย', () => {
    expect(accLog(V, { payAccNo: '0123456789' }, 'น้อย', 't')).toEqual([])
    expect(accLog(V, { payAccNo: '9999999999' }, 'น้อย', '2026-12-29T01:00:00Z')).toEqual([{ at: '2026-12-29T01:00:00Z', by: 'น้อย', from: '6789', to: '9999' }])
  })
  it('หยุดถามเมื่อบัญชีไม่ตรงครั้งก่อน เปลี่ยนแล้วยังไม่เคยจ่าย หรือตรงกับพนักงานหรือผู้ขายอื่น', () => {
    expect(accWarnings(V).stop).toEqual([])
    expect(accWarnings({ ...V, orders: [{ paidDate: '2026-11-30', paidAcc: '1111' }] }).stop[0]).toContain('ลงท้าย 1111 เมื่อ 30/11/2569')
    const log = [{ at: '2026-12-20T01:00:00Z', by: 'น้อย', from: '1111', to: '6789' }]
    expect(accWarnings({ ...V, payLog: log }).stop[0]).toContain('โดย น้อย 20/12/2569')
    expect(accWarnings({ ...V, payLog: log, orders: [{ paidDate: '2026-12-22', paidAcc: '6789' }] }).stop).toEqual([])
    expect(accWarnings(V, { staff: [{ name: 'แดง', bankAccount: '0123456789' }], vendors: [V, { key: 'ข', name: 'ข', payAccNo: '0123456789' }] }).stop).toHaveLength(2)
  })
  it('ชื่อบัญชีไม่ตรง และยังไม่ใส่บัญชี เป็นแค่ข้อควรดู', () => {
    expect(accWarnings({ ...V, payAccName: 'นาย ดำ' }).note).toEqual(['ชื่อบัญชีไม่ตรงกับชื่อผู้ขาย']); expect(accWarnings({ key: 'x' }).note).toHaveLength(1)
  })
  it('สมุดผู้ขายส่งบัญชีมาด้วย', () => expect(vendorRows({ suppliers: [{ id: '1', name: 'ก', payAccNo: '1', payLog: [{}] }], year: '2026' })[0]).toMatchObject({ payAccNo: '1', payLog: [{}] }))
})
