import { describe, it, expect } from 'vitest'
import { myTimedItems, dueAlarms } from './apptAlarm.js'
describe('apptAlarm (v1.0.2016)', () => {
  const T = '2026-12-07'
  const data = {
    followups: [
      { id: 'f1', status: 'pending', dueDate: T, time: '14:00', salesperson: 'น้องเอ', customerName: 'วิภา', phone: '0800000001', customerId: 'c1' },
      { id: 'f2', status: 'pending', dueDate: T, salesperson: 'น้องเอ', customerName: 'ไม่มีเวลา' },
      { id: 'f3', status: 'done', dueDate: T, time: '15:00', salesperson: 'น้องเอ' },
      { id: 'f4', status: 'pending', dueDate: T, time: '15:00', salesperson: 'คนอื่น' },
    ],
    testDrives: [{ id: 't1', date: T, time: '10:30', status: 'scheduled', staff: 'น้องเอ', customerName: 'สมชาย' }],
    appointments: [{ id: 'a1', date: T, time: '16:00', status: 'scheduled', salesperson: 'น้องเอ', custName: 'มานี' }, { id: 'a2', date: T, time: '17:00', status: 'cancelled', salesperson: 'น้องเอ' }],
  }
  it('picks my timed items today, sorted', () => {
    const it_ = myTimedItems(data, { today: T, me: 'น้องเอ' })
    expect(it_.map(i => i.key)).toEqual(['td:t1', 'fu:f1', 'ap:a1'])
    expect(it_[1].nav).toBe('/crm/customers?id=c1')
  })
  it('window: 10 min before → 5 min after, once', () => {
    const it_ = myTimedItems(data, { today: T, me: 'น้องเอ' })
    expect(dueAlarms(it_, 13 * 60 + 49).map(i => i.key)).toEqual([])
    expect(dueAlarms(it_, 13 * 60 + 50).map(i => i.key)).toEqual(['fu:f1'])
    expect(dueAlarms(it_, 14 * 60 + 5).map(i => i.key)).toEqual(['fu:f1'])
    expect(dueAlarms(it_, 14 * 60 + 6).map(i => i.key)).toEqual([])
    expect(dueAlarms(it_, 13 * 60 + 55, new Set(['fu:f1']))).toEqual([])
  })
})
