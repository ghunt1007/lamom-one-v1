import { describe, it, expect } from 'vitest'
import { countDue, lastCount } from './partsPlan.js'
import { failedWork } from './declinedWork.js'
import { pickServiceDue } from '../../workers/serviceDueRemind.js'
import { dueAskReply } from '../../workers/statusAsk.js'
import { nextServiceReminder } from './nextService.js'

const p = (id, used, unitCost, x = {}) => ({ id, used, unitCost, qty: 5, createdAt: '2026-01-01', ...x })
const counted = at => ({ log: [{ at, why: 'นับสต็อกจริง' }] })
describe('countDue', () => {
  it('ตัวใช้เงินมากนับทุก 30 วัน ตัวไม่ค่อยใช้ทุก 180 วัน', () => {
    const rows = [p('big', 100, 1000, counted('2026-11-20')), p('small', 1, 10, counted('2026-11-20'))]
    expect(countDue(rows, '2026-12-29').map(r => [r.id, r.abc])).toEqual([['big', 'A']])
  })
  it('ไม่เคยนับ ถึงรอบตามวันที่เพิ่ม · ของหมดและไม่ค่อยใช้ไม่ต้องนับ', () => expect(countDue([p('a', 0, 5), p('b', 0, 5, { qty: 0 }), p('c', 0, 5, { createdAt: '2026-12-01' })], '2026-12-29').map(r => r.id)).toEqual(['a']))
  it('รับของเข้าไม่ใช่การนับ', () => expect(lastCount({ log: [{ at: '2026-12-01', why: 'รับของเข้า' }] })).toBe(''))
})
describe('งานที่ลูกค้ายังไม่ทำ', () => {
  const r = { id: 'r', type: 'declined', customer: 'ก', phone: '0811111111', plate: '1กก1', dueDate: '2026-12-30', detail: 'ผ้าเบรก' }
  it('สรุปรายการที่ไม่ผ่าน', () => expect(failedWork({ a: [{ text: 'น้ำมันเบรก — ระดับปกติ', status: 'fail', note: 'ดำ' }, { text: 'x', status: 'pass' }] })).toBe('น้ำมันเบรก (ดำ)'))
  it('ระบบไม่ส่งข้อความหรือตอบลูกค้าเองจากรายการนี้', () => {
    const customers = [{ firstName: 'ก', phone: '0811111111', lineUserId: 'U' + 'a'.repeat(32) }]
    expect(pickServiceDue({ reminders: [r], customers, today: '2026-12-29' })).toEqual([])
    expect(pickServiceDue({ reminders: [{ ...r, type: 'time' }], customers, today: '2026-12-29' })).toHaveLength(1)
    expect(dueAskReply({ reminders: [r], today: '2026-12-29' })).toBe(null)
  })
  it('ไม่กันการตั้งเตือนเช็กระยะรอบถัดไป', () => expect(nextServiceReminder({ type: 'service', plate: '1กก1', mileage: 10000 }, '2026-12-29', [r])).toBeTruthy())
})
it('ของที่ลูกค้าถามหาแต่ไม่มี นับเป็นความต้องการ', async () => {
  const { partsPlan } = await import('./partsPlan.js')
  const [p] = partsPlan([{ id: 'a', qty: 0, minQty: 0, asks: [{ at: '2026-12-20', qty: 6 }, { at: '2026-12-10', qty: 3 }, { at: '2026-01-01', qty: 50 }] }], [], [], '2026-12-29')
  expect(p.lost).toEqual({ times: 2, qty: 9 }); expect(p.order).toBe(6); expect(p.used).toBe(0)
})
