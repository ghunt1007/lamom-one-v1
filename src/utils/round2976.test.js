// (v1.0.2976) บอกเจ้าของเอกสารได้ทันที + ประโยคที่เซลส์พิมพ์จริง
import { describe, it, expect } from 'vitest'
import { isLooseDoc, recentDocCustomers } from './docReader.js'
import { salesAlias } from './salesPhrase.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('v1.0.2976', () => {
  it('สลิปเงินเดือนที่ยังไม่รู้เจ้าของ เก็บผลอ่านไว้ลงรายได้ทีหลัง (ชนิดเอกสารไม่นับว่าลงข้อมูลแล้ว)', () => {
    expect(isLooseDoc('customer_doc', { docTypes: ['สลิปเงินเดือน'], customerId: '' })).toBe(true)
    expect(isLooseDoc('customer_doc', { docTypes: ['สลิปเงินเดือน'], customerId: 'c1' })).toBe(false)
  })
  it('ลูกค้าที่เพิ่งส่งเอกสาร: ของฉัน 3 วันล่าสุด ไม่ซ้ำ ใหม่สุดก่อน', () => {
    const now = Date.parse('2026-12-24T10:00:00Z'), d = (id, h, o = {}) => ({ byName: 'วิภา', createdAt: new Date(now - h * 36e5).toISOString(), savedTo: { customerId: id, customerName: 'ชื่อ' + id }, ...o })
    const rows = [d('b', 5), d('a', 1), d('a', 2), d('c', 80), d('x', 1, { byName: 'อื่น' }), d('y', 1, { deleted: true }), { byName: 'วิภา', createdAt: '', savedTo: {} }]
    expect(recentDocCustomers(rows, { by: 'วิภา', now }).map(x => x.id)).toEqual(['a', 'b'])
    expect(recentDocCustomers([], {})).toEqual([])
  })
  it('ประโยคจริง → คำสั่งที่มีอยู่', () => {
    const T = {
      'จองคิวลองขับ S07 พรุ่งนี้ 14:00 ให้มาลี': 'tdbook', 'ขออนุมัติส่วนลด 20000 ให้มาลี': 'discreq', 'ขอของแถมเพิ่มให้มาลี ฟิล์มเซรามิก': 'note',
      'วันนี้มีลูกค้าใหม่กี่คน จากไหนบ้าง': 'newcust', 'พรุ่งนี้เตรียมรถคันไหนบ้าง': 'deliveries',
    }
    for (const [q, t] of Object.entries(T)) expect(parseLineCommand(q).type, q).toBe(t)
    const K = { 'ลูกค้านัดแล้วไม่มา': 'noshow', 'คันไหนยังไม่ตรวจรถก่อนส่ง': 'pdi', 'ส่วนลดสูงสุด S07 เท่าไหร่': 'discount', 'ลีดจากเฟซบุ๊กเดือนนี้กี่คน จองกี่คน': 'newcust', 'ลูกค้าจากบูธเดอะมอลล์ใครยังไม่ได้โทร': 'newcust', 'ใครรับรถครบ 1 เดือนอาทิตย์นี้': 'aftersales' }
    for (const [q, k] of Object.entries(K)) expect(parseLineCommand(q).kind, q).toBe(k)
    expect(salesAlias('มาลีนัดแล้วไม่มา')).not.toBe('ใครนัดแล้วไม่มา')
  })
})
