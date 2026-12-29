import { describe, it, expect } from 'vitest'
import { parseOpsSpec } from './opsQuestions.js'
import { custWorkAnswer } from './custWork.js'
describe('ถามสิทธิ์บริการ', () => {
  it('จับคำถาม', () => {
    for (const q of ['มานะมีสิทธิ์อะไรเหลือบ้าง', 'มานะเหลือเช็กระยะฟรีกี่ครั้ง', 'สิทธิ์ของมานะเหลือกี่ครั้ง', 'สิทธิ์บริการของมานะเหลืออะไรบ้าง', 'คุณมานะเหลือสิทธิ์กี่ครั้ง', 'เช็กระยะฟรีของมานะเหลือกี่ครั้ง', 'มานะมีสิทธิ์เช็กระยะฟรีไหม', 'มานะเหลือสิทธิ์อะไรบ้าง'])
      expect([q, parseOpsSpec(q)]).toMatchObject([q, { kind: 'custwork', cust: 'มานะ', topic: 'right' }])
    for (const q of ['ใครเหลือสิทธิ์ลากี่วัน', 'ฉันเหลือสิทธิ์ลากี่วัน', 'มานะเหลือวันลากี่วัน', 'มานะมีสิทธิ์ลาไหม']) expect(parseOpsSpec(q)?.topic).not.toBe('right')
  })
  it('ตอบ', () => {
    const d = { customers: [{ id: 'c', firstName: 'มานะ', lastName: 'ดี', phone: '0811111111' }], service_rights: [{ name: 'เช็กระยะฟรี', phone: '0811111111', total: 6, used: [{}], expires: '2028-01-01' }] }
    expect(custWorkAnswer({ cust: 'มานะ', topic: 'right' }, d, '2026-12-29').text).toContain('เหลือ 5 จาก 6 ครั้ง ใช้ได้ถึง 01/01/2571')
    expect(custWorkAnswer({ cust: 'มานะ', topic: 'right' }, { ...d, service_rights: [] }, '2026-12-29').text).toContain('ยังไม่มีสิทธิ์บริการ')
  })
})
