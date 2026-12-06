import { describe, it, expect } from 'vitest'
import { crmSalesAlerts } from './crmSalesAlerts.js'

describe('crmSalesAlerts (v1.0.1932)', () => {
  it('counts the three sales gaps', () => {
    const today = '2026-12-06'
    const a = crmSalesAlerts({
      today,
      quotes: [{ id: 'q1', status: 'accepted', customerName: 'ก', createdDate: '2026-12-01' }, { id: 'q2', status: 'sent', customerName: 'ข', sentDate: '2026-11-25', createdDate: '2026-11-25', validUntil: '2026-12-25' }],
      drives: [{ id: 't1', customerName: 'มานี', date: '2026-12-04', status: 'done', result: 'interested', model: 'S07' }],
      negs: [{ customer: 'วิภา', model: 'S07', discount: 20000, status: 'approved', date: '2026-12-05' }],
    })
    expect(a.map(x => x.icon)).toEqual(['📄', '🧾', '💰'])
    expect(a[0].msg).toContain('2 ใบ')
  })
  it('nothing → empty', () => expect(crmSalesAlerts({ today: '2026-12-06' })).toEqual([]))
})
