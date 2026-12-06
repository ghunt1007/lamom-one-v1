import { describe, it, expect } from 'vitest'
import { walkInPlan, walkInQuotePrefill } from './walkInLead.js'

describe('walkInPlan (v1.0.1926)', () => {
  const w = { name: 'มานี ใจดี', phone: '081-234-5678', interestedIn: 'DEEPAL S07', interest: 'hot', outcome: 'quotation', staff: 'เอ', notes: 'มากับครอบครัว' }
  it('new phone → lead from walk-in, hot, assigned, next quote', () => {
    const p = walkInPlan(w, [])
    expect(p.lead).toMatchObject({ firstName: 'มานี', lastName: 'ใจดี', phone: '0812345678', source: 'walk-in', temperature: 'hot', assignedTo: 'เอ', interestedModel: 'DEEPAL S07' })
    expect(p.next).toBe('quote')
  })
  it('existing phone → link, no new lead', () => {
    const p = walkInPlan(w, [{ id: 'c1', phone: '0812345678', firstName: 'มานี' }])
    expect(p.lead).toBe(null)
    expect(p.dup.id).toBe('c1')
  })
  it('no phone → nothing to create', () => {
    expect(walkInPlan({ ...w, phone: '' }, []).lead).toBe(null)
    expect(walkInPlan({ ...w, phone: '', outcome: 'leave' }, []).next).toBe(null)
    expect(walkInPlan({ ...w, outcome: 'test_drive' }, []).next).toBe('td')
  })
  it('unsure model / unassigned not copied', () => {
    expect(walkInPlan({ ...w, interestedIn: 'ยังไม่แน่ใจ', staff: 'ยังไม่ระบุ' }, []).lead).toMatchObject({ interestedModel: '', assignedTo: '' })
  })
  it('quote prefill', () => {
    expect(walkInQuotePrefill(w, null, 'n1')).toMatchObject({ customerId: 'n1', customerName: 'มานี ใจดี', interestedModel: 'DEEPAL S07', salesperson: 'เอ' })
    expect(walkInQuotePrefill(w, { id: 'c1', firstName: 'มานี', lastName: 'ส', phone: '0812345678' })).toMatchObject({ customerId: 'c1', customerName: 'มานี ส' })
  })
})
