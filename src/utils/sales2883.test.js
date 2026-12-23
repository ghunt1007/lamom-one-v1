import { describe, it, expect } from 'vitest'
import { salesPhraseRewrite as R } from './salesPhrase.js'
import { noteSearchTerm, noteSearchAnswer, parseOpsSpec } from './opsQuestions.js'
import { parseLineCommand, parseThaiDue } from '../../workers/daily-report.js'
import { suggestNextDue } from './nextFollowup.js'

describe('v1.0.2883', () => {
  it('ค้นคำที่ลูกค้าพูด เจอทั้งโน้ต ผลโทร ผลนัด', () => {
    const customers = [{ id: 'a', firstName: 'วิภา' }, { id: 'b', firstName: 'สมชาย' }, { id: 'c', firstName: 'มานี' }]
    const r = noteSearchAnswer({ customers, term: 'หลังปีใหม่', notes: [], logs: [{ customerId: 'a', note: 'ค่อยคุย โทรกลับ หลังปีใหม่ (บันทึกผ่าน LINE)', createdAt: '2026-12-20T03:00:00Z' }, { customerId: 'zz', note: 'หลังปีใหม่' }], followups: [{ customerId: 'b', result: 'ขอหลังปีใหม่', dueDate: '2026-12-21' }] })
    expect(r.n).toBe(2); expect(r.text).toContain('วิภา'); expect(r.text).toContain('20/12/2569'); expect(r.text).not.toContain('บันทึกผ่าน LINE'); expect(r.text).not.toContain('มานี')
    expect(noteSearchTerm('ลูกค้าที่บอกหลังปีใหม่มีใครบ้าง')).toBe('หลังปีใหม่')
    expect(noteSearchTerm('ลูกค้าที่บอกว่าแพงมีใครบ้าง')).toBe('แพง')
  })
  it('ปีหน้า', () => {
    expect(parseThaiDue('ปีหน้า', '2026-12-23')).toBe('2027-01-04')
    expect(suggestNextDue('เลื่อนไปปีหน้า', '2026-12-23').dueDate).toBe('2027-01-04')
    expect(suggestNextDue('ปีหน้าลูกเข้ามหาลัย', '2026-12-23')?.why).not.toBe('หลังปีใหม่')
    expect(parseLineCommand('วิภาบอกปีหน้าค่อยคุย')).toMatchObject({ type: 'touch', q: 'วิภา', when: 'ปีหน้า' })
  })
  it('ได้รถจากที่อื่น / ถามรถพร้อมส่ง / อัตราปิด', () => {
    expect(parseLineCommand('วิภาได้รถจากที่อื่นแล้ว')).toMatchObject({ type: 'lost', q: 'วิภา' })
    expect(parseLineCommand('วิภาถามว่ามีรถพร้อมส่งไหม').type).toBe('stock')
    expect(R('ลูกค้าได้รถแล้ว')).toBeNull()
    expect(parseOpsSpec('ปิดการขายเดือนนี้กี่เปอร์เซ็นต์')?.kind).toBe(parseOpsSpec('อัตราปิดการขายเดือนนี้')?.kind)
    expect(parseLineCommand('ลูกค้าจากเฟสวันนี้')).toMatchObject({ type: 'ops', kind: 'newcust' })
    expect(parseLineCommand('ลูกค้าใหม่วันนี้').type).not.toBe('ops')
  })
})
