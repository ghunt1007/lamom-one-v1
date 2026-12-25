// (v1.0.3126) งานบริการ: ซ่อมเกินกำหนด · ยังไม่มารับรถซ่อม · ค่าซ่อมรวม · เข้าศูนย์ล่าสุด · บูธ "ใครต้องไป" · โพสต์ที่ต้องลงวันนี้
import { describe, it, expect } from 'vitest'
import { parseOpsSpec, serviceAnswer } from './opsQuestions.js'
import { custAsk, custAskLine } from './custAsk.js'

describe('v1.0.3126', () => {
  it('parses', () => {
    expect(parseOpsSpec('งานซ่อมที่เกินกำหนด')).toEqual({ kind: 'service', slow: true, day: 'today' })
    expect(parseOpsSpec('ลูกค้าที่ยังไม่มารับรถซ่อม')).toEqual({ kind: 'jobready' })
    expect(parseOpsSpec('ค่าซ่อมเดือนนี้รวมเท่าไหร่')?.kind).toBe('servicerev')
    expect(parseOpsSpec('ใครต้องไปบูธเสาร์นี้')?.kind).toBe('boothshift')
    expect(parseOpsSpec('โพสต์ที่ตั้งเวลาไว้')).toEqual({ kind: 'schedposts' }) // (v1.0.3127) "โพสต์ที่ต้องลงวันนี้" ย้ายไปแผนคอนเทนต์ (dutyAsk post)
    expect(custAsk('มาลีเช็คระยะล่าสุดเมื่อไหร่')).toEqual({ who: 'มาลี', topic: 'svclast' })
    expect(custAsk('มาลีเข้าศูนย์ครั้งหน้าเมื่อไหร่')?.topic).toBe('service')
  })
  it('slow jobs, oldest first', () => {
    const r = serviceAnswer([], [{ custName: 'ก', status: 'inprogress', createdAt: '2026-12-15' }, { custName: 'ข', status: 'waiting_parts', createdAt: '2026-12-24' }, { custName: 'ค', status: 'delivered', createdAt: '2026-12-01' }, { custName: 'ง', status: 'done', createdAt: '2026-12-01' }], { today: '2026-12-25', slow: true })
    expect(r.n).toBe(2)
    expect(r.text).toMatch(/ค้างเกิน 3 วัน 1 งาน[\s\S]*• ก .*10 วัน ⚠️[\s\S]*• ข/)
    expect(r.text).toContain('รอลูกค้ามารับอีก 1 คัน')
  })
  it('last service visit', () => {
    const c = { id: 'c1', firstName: 'มาลี' }
    const t = custAskLine('svclast', { c, appts: [{ customerId: 'c1', date: '2026-10-01', type: 'เช็คระยะ 10,000' }, { customerId: 'c1', date: '2027-01-05' }, { customerId: 'c1', date: '2026-11-01', status: 'cancelled' }], today: '2026-12-25' })
    expect(t).toContain('เข้าศูนย์ล่าสุด 01/10/2569 · เช็คระยะ 10,000')
    expect(custAskLine('svclast', { c, appts: [], today: '2026-12-25' })).toContain('ยังไม่มีประวัติ')
  })
})
