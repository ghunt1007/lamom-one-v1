import { describe, it, expect } from 'vitest'
import { fieldKind, findPeople, bookingOf, fillFor } from './smartForm.js'

describe('smartForm (v1.0.3280)', () => {
  it('รู้ว่าช่องไหนคืออะไรจากป้าย', () => {
    const k = (label, o = {}) => fieldKind({ label, ...o })
    expect(['ชื่อลูกค้า *', 'ลูกค้า', 'เบอร์โทร', 'เบอร์โทรศัพท์ *', 'รุ่นรถ', 'รถใหม่ที่สนใจ', 'ทะเบียน', 'ทะเบียนรถ *', 'VIN', 'เลขตัวถัง (VIN)', 'ยี่ห้อ', 'รถ / ทะเบียน', 'ลูกหนี้ *', 'ชื่อ/บริษัท *'].map(x => k(x)))
      .toEqual(['cust', 'cust', 'phone', 'phone', 'model', 'model', 'plate', 'plate', 'vin', 'vin', 'brand', 'car', 'cust', 'cust'])
    expect(k('ชื่อ-นามสกุล', { id: 'ap-cust' })).toBe('cust'); expect(k('ชื่อ *', { id: 'rs-name', placeholder: 'ชื่อลูกค้า' })).toBe('cust')
    // ชื่ออย่างอื่นที่ไม่ใช่ลูกค้า ห้ามขึ้นรายชื่อลูกค้า
    expect(k('ชื่อ *', { id: 'sf-name' })).toBeNull(); expect(k('ชื่อบริษัท', { id: 'co-name' })).toBeNull(); expect(k('ชื่ออะไหล่', { id: 'pf-name' })).toBeNull(); expect(k('ประเภทลูกค้า')).toBeNull(); expect(k('จำนวนลูกค้า')).toBeNull()
    expect(k('', { id: 'q', placeholder: 'ค้นหาลูกค้า' })).toBeNull(); expect(k('รุ่นรถ', { type: 'number' })).toBeNull()
  })
  const c = { id: 'c1', firstName: 'มาลี', lastName: 'ใจงาม', phone: '081-234-5678', interestedModel: 'DEEPAL S05' }
  it('ใบจองของลูกค้า: รหัสก่อน แล้วเบอร์ ไม่เอาใบที่ถอนจองหรือของคนอื่น', () => {
    const b = [{ id: 1, customerId: 'c2', phone: '0812345678', bookingDate: '2026-12-20' }, { id: 2, customerId: 'c1', bookingDate: '2026-10-01', brand: 'DEEPAL', model: 'S07' }, { id: 3, customerId: 'c1', bookingDate: '2026-12-01', status: 'ถอนจอง' }]
    expect(bookingOf(c, b).id).toBe(2)
    expect(bookingOf(c, [{ id: 9, phone: '0812345678' }]).id).toBe(9)
    expect(bookingOf(c, [{ id: 9, custName: 'มาลี ใจงาม', phone: '0899999999' }])).toBeNull()
    expect(bookingOf({ ...c, phone: '' }, [{ id: 9, custName: 'คุณมาลี ใจงาม' }]).id).toBe(9)
  })
  it('หาจากทะเบียนหรือเบอร์ก็ได้', () => {
    const cs = [{ ...c, plate: '1กข 1234 กรุงเทพ' }, { id: 'c2', firstName: 'ก', phone: '0899999999' }]
    expect(findPeople('plate', '1กข1234', cs).map(x => x.id)).toEqual(['c1']); expect(findPeople('plate', '1ก', cs)).toEqual([])
    expect(findPeople('phone', '5678', cs).map(x => x.id)).toEqual(['c1']); expect(findPeople('phone', '081', cs)).toEqual([]); expect(findPeople('cust', 'ม', cs)).toEqual([])
    expect(fillFor(cs[0], null).car).toBe('DEEPAL S05 1กข 1234 กรุงเทพ')
  })
  it('ค่าที่เติม: ใช้รถในใบจองก่อนรถที่สนใจ', () => {
    expect(fillFor(c, null).model).toBe('DEEPAL S05'); expect(fillFor(c, { brand: 'DEEPAL', model: 'S07', vin: 'X1' })).toMatchObject({ model: 'DEEPAL S07', vin: 'X1', phone: '081-234-5678', plate: '' })
    expect(fillFor(c, { brand: 'DEEPAL', model: 'S07' }, true)).toMatchObject({ brand: 'DEEPAL', model: 'S07' })
    expect(fillFor(c, { brand: 'DEEPAL', model: 'DEEPAL S07' }, true).model).toBe('S07'); expect(fillFor(c, { brand: 'DEEPAL', model: 'DEEPAL S07' }).model).toBe('DEEPAL S07'); expect(fillFor({ ...c, interestedModel: '' }, null)).toMatchObject({ brand: '', model: '' })
  })
})
