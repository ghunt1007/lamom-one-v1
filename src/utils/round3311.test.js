import { describe, it, expect } from 'vitest'
import { dsrDeadline, dsrRows, consentBook } from './pdpaBook.js'
import { yearCost, welfareTotals } from './welfareBook.js'
import { dupGroups, pairKey } from './dupGroups.js'
import { mergePatch } from './mergeCustomers.js'
describe('PDPA', () => {
  it('ครบกำหนดนับจากวันที่รับเรื่อง ไม่ใช่วันที่พิมพ์', () => { expect(dsrDeadline('2026-12-01')).toBe('2026-12-31'); const r = dsrRows([{ id: 1, received: '2026-11-01', deadline: '2026-12-01', status: 'pending' }, { id: 2, deadline: '2027-01-02', status: 'pending' }, { id: 3, deadline: '2026-01-01', status: 'done' }], '2026-12-29'); expect(r.map(x => [x.id, x.late, x.soon])).toEqual([[1, true, false], [2, false, true], [3, false, false]]) })
  it('เจอคนที่ทะเบียนเดิมไม่รับ แต่แฟ้มยังส่งได้', () => {
    const b = consentBook([{ id: 'a', firstName: 'ก', phone: '081-222-3333' }, { id: 'b', phone: '0812224444', marketingConsent: 'no' }], [{ phone: '+66812223333', consents: { marketing: false } }, { phone: '0812224444', consents: { marketing: false } }, { customer: 'ไม่มีแฟ้ม', phone: '0899999999' }])
    expect(b.rows.map(r => r.mismatch)).toEqual([true, false]); expect(b.loose.length).toBe(1)
  })
})
describe('สวัสดิการ', () => it('รายเดือนคูณสิบสอง ปิดแล้วไม่นับ', () => { expect(yearCost({ cost: 100, period: 'รายเดือน', enrolled: 2 })).toBe(2400); expect(yearCost({ cost: 100, period: 'รายเดือน', enrolled: 2, active: false })).toBe(0); expect(welfareTotals([{ cost: 1000, period: 'รายปี', members: [{}, {}] }], 4)).toEqual({ live: 1, cost: 2000, perHead: 500 }) }))
describe('ลูกค้าซ้ำ', () => {
  const cs = [{ id: 'a', firstName: 'ก', phone: '0812223333', createdAt: '2026-01-01' }, { id: 'b', firstName: 'ข', phone: '+66812223333', createdAt: '2026-02-01', bookingId: 'x' }, { id: 'c', firstName: 'มาลี', lastName: 'ใจดี', phone: '0811111111' }, { id: 'd', firstName: 'มาลี', lastName: 'ใจดี', phone: '0822222222' }, { id: 'e', firstName: 'มาลี' }, { id: 'f', firstName: 'มาลี' }]
  it('คนที่มีใบจองเป็นหลัก และชื่อเดี่ยวไม่นับว่าซ้ำ', () => { const g = dupGroups(cs); expect(g.map(x => [x.why, x.records.map(r => r.id)])).toEqual([['phone', ['b', 'a']], ['name', ['c', 'd']]]) })
  it('บอกว่าไม่ซ้ำแล้วไม่ขึ้นอีก แต่ถ้ามีคนเพิ่มในกลุ่มต้องขึ้นใหม่', () => { expect(dupGroups(cs, new Set([pairKey(['a', 'b'])])).length).toBe(1); expect(dupGroups([...cs, { id: 'z', phone: '0812223333' }], new Set([pairKey(['a', 'b'])])).length).toBe(2) })
  it('รวมแล้วคำขอไม่รับข่าวสารต้องไม่หาย', () => { expect(mergePatch({ marketingConsent: 'yes', marketingConsentAt: '2026-01-01' }, [{ marketingConsent: 'no', marketingConsentAt: '2026-05-01' }]).marketingConsent).toBe('no'); expect(mergePatch({ marketingConsent: 'yes', marketingConsentAt: '2026-06-01' }, [{ marketingConsent: 'no', marketingConsentAt: '2026-05-01' }]).marketingConsent ?? 'yes').toBe('yes') })
})
