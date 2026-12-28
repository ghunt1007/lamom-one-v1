import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec, workdaysAnswer, allMeetings, meetingsAnswer } from './opsQuestions.js'
import { lineOpsAnswer } from '../../workers/lineOps.js'

const kind = q => parseOpsSpec(normalizeQuery(q))?.kind
describe('v1.0.3261 LAMI/ไลน์', () => {
  it('ประโยคพูดที่เดิมไม่มีคำตอบ', () => {
    const same = [['เดือนนี้มัดจำรวมเท่าไหร่', 'ยอดมัดจำเดือนนี้'], ['ใช้เวลาเฉลี่ยกี่วันจากจองถึงส่งมอบ', 'จองถึงส่งมอบกี่วัน'], ['ควรโทรหาใครก่อน', 'วันนี้ควรโทรหาใคร'], ['วันนี้มีรถเข้ากี่คัน', 'รถเข้าวันนี้'],
      ['ทะเบียนขาวใครยังไม่ได้', 'ใครยังไม่ได้ป้ายขาว'], ['ฉันทำอะไรค้างไว้บ้าง', 'งานของฉันวันนี้'], ['วันนี้ต้องส่งเอกสารอะไรบ้าง', 'ลูกค้าที่เอกสารยังไม่ครบ'], ['เฉลี่ยตอบลีดเร็วแค่ไหน', 'ใครตอบลีดเร็วสุด'],
      ['เดือนหน้าจะขายได้กี่คัน', 'เดือนหน้าน่าจะส่งมอบได้กี่คัน'], ['ค่าใช้จ่ายเดือนนี้เทียบเดือนก่อน', 'ค่าใช้จ่ายเดือนนี้'], ['รุ่นไหนเหมาะกับครอบครัว', 'แนะนำรถ SUV']]
    for (const [a, b] of same) expect(normalizeQuery(a), a).toBe(normalizeQuery(b))
  })
  it('ไม่แย่งคำถามอื่น', () => {
    for (const q of ['มาลีจองถึงขั้นไหนแล้ว', 'โทรหามาลีก่อน', 'รถเข้าเมื่อไหร่', 'เหลือกี่วันป้ายแดงมาลีหมด']) expect(normalizeQuery(q), q).not.toMatch(/^(?:จองถึงส่งมอบกี่วัน|วันนี้ควรโทรหาใคร|รถเข้าวันนี้กี่คัน)$/)
    expect(kind('เหลือกี่วันป้ายแดงมาลีหมด')).not.toBe('workdays')
  })
  it('วันทำการที่เหลือ หักเฉพาะวันที่ร้านหยุดจริง', () => {
    expect(kind('เหลือกี่วันทำการเดือนนี้')).toBe('workdays')
    const h = [{ date: '2026-12-31', name: 'สิ้นปี', showroomOpen: false }, { date: '2026-12-30', name: 'บัญชีหยุด', departments: ['บัญชี'], showroomOpen: true }, { date: '2027-01-01', name: 'ปีใหม่' }]
    const r = workdaysAnswer(h, { today: '2026-12-28' })
    expect(r.text).toContain('เหลือ 4 วัน'); expect(r.text).toContain('เหลือวันขาย 3 วัน'); expect(r.text).not.toContain('ปีใหม่')
    expect(JSON.stringify(lineOpsAnswer('workdays', { kind: 'workdays' }, { holidays: h }, '2026-12-28', () => true))).toContain('วันขาย 3 วัน')
  })
  it('ประชุมจากหน้าประชุมทีมถูกนับด้วย', () => {
    const t = meetingsAnswer(allMeetings([], [{ title: 'ประชุมเปิดปี', date: '2027-01-04', time: '09:00', type: 'monthly' }, { title: 'จบแล้ว', date: '2027-01-05', done: true }]), { today: '2026-12-28' }).text
    expect(t).toContain('ประชุมเปิดปี'); expect(t).not.toContain('จบแล้ว')
  })
})
