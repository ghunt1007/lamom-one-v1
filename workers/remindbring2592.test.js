// (v1.0.2592) เตือนนัดรับรถพรุ่งนี้ แนบสิ่งที่ต้องเตรียม + ลิงก์ติดตามรถ
import { describe, it, expect } from 'vitest'
import { pickApptReminders, remindText } from './apptRemind.js'

describe('delivery reminder bring list (v1.0.2592)', () => {
  it('adds bring list and track link for delivery only', () => {
    const { send } = pickApptReminders({ bookings: [{ id: 'b1', status: 'รอส่งมอบ', custName: 'คุณวิภา', brand: 'DEEPAL', model: 'S07', deliveryDate: '2026-12-22', deliveryTime: '14:00', lineUserId: 'U0123456789abcdef', financeCo: 'ธนาคารทดสอบ', financeAmount: 900000, shareToken: 'ABCDEFGHJKLMNPQRSTUVWX' }], tomorrow: '2026-12-22' })
    expect(send[0].text).toContain('สิ่งที่ต้องเตรียมมา'); expect(send[0].text).toContain('บัตรประชาชน')
    expect(send[0].text).toContain('/track.html?t=ABCDEFGHJKLMNPQRSTUVWX')
    expect(remindText('testdrive', { name: 'เอ', date: '2026-12-22' })).not.toContain('สิ่งที่ต้องเตรียม')
  })
})

describe('map link in reminders (v1.0.2613)', () => {
  it('adds map for delivery and test drive', () => {
    const map = 'https://www.google.com/maps/search/?api=1&query=abc'
    const { send } = pickApptReminders({ bookings: [{ id: 'b1', status: 'รอส่งมอบ', custName: 'คุณวิภา', model: 'S07', deliveryDate: '2026-12-22', lineUserId: 'U0123456789abcdef' }], testDrives: [{ id: 't1', date: '2026-12-22', customerId: 'c1', model: 'S07' }], customers: [{ id: 'c1', firstName: 'เอ', lineUserId: 'U0123456789abcdee' }], tomorrow: '2026-12-22', map })
    expect(send).toHaveLength(2); send.forEach(x => expect(x.text).toContain('📍 แผนที่โชว์รูม: ' + map))
    expect(remindText('delivery', { date: '2026-12-22', map: 'javascript:x' })).not.toContain('แผนที่')
  })
})
