import { it, expect } from 'vitest'
import { customerIndex } from './custIndex.js'
const A = { id: 'a', firstName: 'ทดสอบ', lastName: 'ระบบ' }, B = { id: 'b', firstName: 'สมมติ', lastName: 'ดี', phone: '081-111-1111' }
it('เบอร์ก่อน แล้วชื่อเต็มของแฟ้มที่ไม่มีเบอร์', () => {
  const i = customerIndex([A, B])
  expect(i.find({ phone: '0811111111', custName: 'ใครก็ได้' }).c.id).toBe('b')
  expect(i.find({ phone: '0822222222', custName: 'นาย ทดสอบ  ระบบ' })).toEqual({ c: A, fill: { phone: '0822222222' } })
})
it('ชื่อซ้ำสองแฟ้ม / มีเบอร์คนละเบอร์ / มีแต่ชื่อต้น → ไม่เดา', () => {
  expect(customerIndex([A, { ...A, id: 'x' }]).find({ phone: '0822222222', custName: 'ทดสอบ ระบบ' })).toBeNull()
  expect(customerIndex([B]).find({ phone: '0822222222', custName: 'สมมติ ดี' })).toBeNull()
  expect(customerIndex([{ id: 'n', firstName: 'ทดสอบ' }]).find({ phone: '0822222222', custName: 'ทดสอบ' })).toBeNull()
  expect(customerIndex([{ ...A, deleted: true }]).find({ custName: 'ทดสอบ ระบบ' })).toBeNull()
})
