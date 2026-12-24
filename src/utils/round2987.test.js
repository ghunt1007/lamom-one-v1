import { it, expect } from 'vitest'
import { custAsk, custAskLine, visitsOf } from './custAsk.js'

it('เคยมาโชว์รูมไหม', () => {
  for (const q of ['วิภาเคยมาโชว์รูมไหม', 'วิภามาโชว์รูมวันไหน', 'วิภามากี่ครั้งแล้ว', 'วิภาเคยมาร้านกี่ครั้ง', 'วิภามาล่าสุดเมื่อไหร่']) expect(custAsk(q), q).toEqual({ who: 'วิภา', topic: 'visits' })
  for (const q of ['วันนี้ใครมาโชว์รูม', 'ลูกค้ามาโชว์รูมกี่คน', 'วิภามาโชว์รูมแล้ว', 'วิภามาจากไหน']) expect(custAsk(q)?.topic, q).not.toBe('visits')
  const c = { id: 'c1', firstName: 'วิภา', lastName: 'ดี', phone: '0820000000' }
  const v = visitsOf({ appts: [{ custName: 'วิภา ดี', date: '2026-12-20', status: 'arrived', purpose: 'ดูรถ' }, { phone: '082-000-0000', date: '2026-12-28', time: '10:00', status: 'scheduled' }, { customerId: 'x', phone: '0820000000', date: '2026-12-01', status: 'arrived' }], walkins: [{ name: 'วิภา', phone: '0820000000', visitTime: '2026-12-09T20:00:00.000Z', interestedIn: 'S07' }], drives: [{ customerId: 'c1', date: '2026-12-20', status: 'done', model: 'S07' }] }, c)
  const t = custAskLine('visits', { visits: v, c, today: '2026-12-24' })
  expect(t).toContain('2 ครั้ง ล่าสุด 20/12/2569'); expect(t).toContain('ดูรถ · ทดลองขับ S07'); expect(t).toContain('10/12/2569'); expect(t).toContain('นัดไว้ 28/12/2569 10:00')
  expect(custAskLine('visits', { visits: [{ date: '2026-12-01', came: false, what: 'ดูรถ' }], c, today: '2026-12-24' })).toContain('นัด 01/12/2569 (ดูรถ) ยังไม่ได้บันทึก')
  expect(custAskLine('visits', { visits: [], c, today: '2026-12-24' })).toContain('ยังไม่มีบันทึก')
})
