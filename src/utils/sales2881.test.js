import { describe, it, expect } from 'vitest'
import { salesPhraseRewrite as R } from './salesPhrase.js'
import { lamiPhrase } from './queryNormalize.js'
import { afterNewYear, suggestNextDue } from './nextFollowup.js'
import { parseOpsSpec } from './opsQuestions.js'
import { parseLamiCommand } from './lamiCommands.js'
import { parseLineCommand, parseThaiDue } from '../../workers/daily-report.js'

describe('v1.0.2881 ประโยคที่เซลส์พิมพ์จริง', () => {
  it('ใบเสนอที่บอกรุ่นก่อนชื่อ / ส่งซ้ำ / สี', () => {
    expect(R('ขอใบเสนอ S07 ดาวน์ 15% 72 งวด ให้วิภา')).toBe('ออกใบเสนอ วิภา S07 ดาวน์ 15% 72 งวด')
    expect(R('ส่งใบเสนอวิภาอีกที')).toBe('ส่งใบเสนอ วิภา')
    expect(R('สีรถ S07')).toBe('S07 มีสีอะไรบ้าง')
    expect(R('วิภาไม่รับสาย 3 รอบแล้ว')).toBe('วิภาไม่รับสาย')
  })
  it('ขอคุยเดือนหน้า/หลังปีใหม่ = ผลคุย + วันโทรกลับ', () => {
    expect(R('วิภาบอกเดือนหน้าค่อยว่ากัน')).toBe('โทรแล้ว วิภา ค่อยว่ากัน โทรกลับ เดือนหน้า')
    expect(parseLineCommand('วิภาบอกเดือนหน้าค่อยว่ากัน')).toMatchObject({ type: 'touch', q: 'วิภา', when: 'เดือนหน้า' })
    expect(parseLineCommand('วิภาบอกหลังปีใหม่ค่อยคุย')).toMatchObject({ type: 'touch', q: 'วิภา', when: 'หลังปีใหม่' })
    expect(R('ลูกค้าบอกเดือนหน้าค่อยว่ากัน')).toBeNull()
  })
  it('หลังปีใหม่ = วันทำงานแรกหลัง 3 ม.ค.', () => {
    expect(afterNewYear('2026-12-23')).toBe('2027-01-04')
    expect(afterNewYear('2027-01-02')).toBe('2027-01-04')
    expect(afterNewYear('2027-01-04')).toBe('2028-01-04')
    expect(afterNewYear('2025-12-20')).toBe('2026-01-05') // 4 ม.ค. 69 = อาทิตย์
    expect(parseThaiDue('หลังปีใหม่', '2026-12-23')).toBe('2027-01-04')
    expect(suggestNextDue('โทรกลับหลังปีใหม่', '2026-12-23').dueDate).toBe('2027-01-04')
    const c = [{ id: 'a', firstName: 'วิภา', lastName: 'ก' }]
    expect(parseLamiCommand(lamiPhrase('วิภาบอกหลังปีใหม่ค่อยคุย'), c, '2026-12-23')[0]).toMatchObject({ kind: 'log', next: { dueDate: '2027-01-04' } })
  })
  it('LAMI เข้าใจประโยคเตือนเหมือน LINE', () => {
    expect(lamiPhrase('พรุ่งนี้โทรวิภา 10 โมง')).toBe('นัด วิภา 10 โมง พรุ่งนี้')
    expect(lamiPhrase('วิภาจะมาดูรถเสาร์นี้')).toBe('นัด วิภา เสาร์นี้ ดูรถ')
    expect(lamiPhrase('พรุ่งนี้ต้องโทรหาใคร')).toBe('งานพรุ่งนี้')
    for (const s of ['โทรหาวิภา', 'ลูกค้าจะมาดูรถวันนี้กี่คน', 'วันนี้ควรโทรหาใคร']) expect(lamiPhrase(s)).toBe(s)
  })
  it('เงินจองคืนได้ไหม ไม่ใช่รายชื่อรอคืนเงิน', () => {
    expect(parseOpsSpec('เงินจองคืนได้ไหม')?.kind).not.toBe('refund')
    expect(parseOpsSpec('ใครต้องคืนเงินจองบ้าง')?.kind).toBe('refund')
  })
  it('ใครรับรถก่อนปีใหม่', async () => {
    for (const q of ['ใครส่งมอบก่อนปีใหม่บ้าง', 'ก่อนสิ้นปีต้องส่งมอบใครบ้าง', 'ใครขอรับรถก่อนปีใหม่']) { expect(parseOpsSpec(q), q).toMatchObject({ kind: 'delivery', day: 'restyear' }); expect(parseLineCommand(q), q).toMatchObject({ type: 'ops', kind: 'delivery', spec: { day: 'restyear' } }) }
    const { deliveryAnswer } = await import('./opsQuestions.js')
    const r = deliveryAnswer([{ custName: 'ก', status: 'รอส่งมอบ', deliveryDate: '2026-12-30' }, { custName: 'ข', status: 'รอส่งมอบ', deliveryDate: '2027-01-05' }, { custName: 'ค', status: 'ได้รถแล้วรอสั่งแต่ง' }, { custName: 'ง', status: 'ถอนจอง' }], { today: '2026-12-23', day: 'restyear' })
    expect(r.text).toContain('30/12/2569'); expect(r.text).not.toContain('05/01'); expect(r.text).toContain('ยังไม่นัดวันส่ง 1 คัน')
    expect(R('ปีใหม่นี้มีโปรอะไร')).toBe('โปรเดือนนี้มีอะไรบ้าง'); expect(R('โปรสิ้นปีมีอะไรบ้าง')).toBe('โปรเดือนนี้มีอะไรบ้าง')
  })
})
