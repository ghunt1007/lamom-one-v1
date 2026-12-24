// (v1.0.2962) ลีดจากคนแนะนำ · "อีก 1 อาทิตย์" · เลื่อนวันรับรถ · ดาวน์แสน
import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
import { parseLineLead } from '../src/utils/leadText.js'
import { parseLamiCommand } from '../src/utils/lamiCommands.js'
import { spanToDays, suggestNextDue } from '../src/utils/nextFollowup.js'
import { parsePaySpec } from '../src/utils/payQuestions.js'
import { parseOpsSpec } from '../src/utils/opsQuestions.js'
import { storyTip } from '../src/utils/storyTips.js'
import { salesAlias } from '../src/utils/salesPhrase.js'
import { VEHICLES } from '../src/data/vehicleList.js'

const CS = [{ id: 'c1', firstName: 'มาลี', lastName: 'ทดสอบ', phone: '0810000000', bookingId: 'b1' }]
const today = '2026-12-24'
const lami = q => parseLamiCommand(q, CS, today)[0]

describe('ลีดจากคนแนะนำ', () => {
  it('ชื่อเป็นของเพื่อน คนแนะนำอยู่ในโน้ต', () => {
    for (const q of ['ลีดใหม่ มาลีแนะนำเพื่อนชื่อ สมใจ 0893334444 S05', 'ลีดใหม่ สมใจ เพื่อนมาลี 0893334444 S05']) {
      const x = parseLineLead(q, ['DEEPAL S05'])
      expect(x, q).toMatchObject({ name: 'สมใจ', contact: '0893334444', source: 'referral' })
      expect(x.note, q).toMatch(/มาลีแนะนำมา/)
    }
    expect(parseLineLead('ลีดใหม่ สมใจ ใจดี 0893334444').name).toBe('สมใจ ใจดี')
    expect(parseLineLead('เพิ่มลูกค้า ก้อง 0812223333 จากติ๊กต่อก').source).toBe('tiktok')
  })
})

describe('นัดอีกกี่อาทิตย์', () => {
  it('ไม่ใช่วันอาทิตย์', () => {
    expect(spanToDays('นัดโทรมาลีอีก 1 อาทิตย์')).toBe('นัดโทรมาลีอีก 7 วัน')
    expect(spanToDays('อีกเดือนนึงค่อยโทร')).toBe('อีก 30 วัน ค่อยโทร')
    for (const q of ['นัดโทรมาลีวันอาทิตย์', 'นัดโทรมาลีอาทิตย์หน้า', 'นัดโทรมาลีเดือนหน้า']) expect(spanToDays(q)).toBe(q)
    expect(suggestNextDue('อีก 3 เดือนค่อยโทร', today).dueDate).toBe('2027-03-24')
    expect(suggestNextDue('วันอาทิตย์', today).dueDate).toBe('2026-12-27')
    expect(parseLineCommand('นัดโทรสมชายอีก 2 อาทิตย์')).toMatchObject({ type: 'plan', q: 'สมชาย', when: '+14' })
    expect(lami('นัดโทรมาลีอีก 1 อาทิตย์')).toMatchObject({ dueDate: '2026-12-31' })
    expect(lami('มาลีขอเวลาคิด 1 อาทิตย์')).toMatchObject({ dueDate: '2026-12-31' })
  })
})

describe('คำพูดเซลส์', () => {
  it('เลื่อนวันรับรถ = แก้วันส่งมอบ', () => {
    expect(parseLineCommand('สมชายขอเปลี่ยนวันรับรถเป็น 30 ธันวา')).toMatchObject({ type: 'dlvset', q: 'สมชาย' })
    expect(lami(salesAlias('มาลีขอเปลี่ยนวันรับรถเป็น 30 ธันวา'))).toMatchObject({ kind: 'deliv', dueDate: '2026-12-30' })
  })
  it('รถมาถึงแล้ว ไม่ใช่เจอตัวลูกค้า · ไม่เอารถแล้ว = เสียดีล', () => {
    expect(lami('รถมาลีมาถึงแล้ว')?.kind).not.toBe('log')
    expect(lami('มาลีมาถึงโชว์รูมแล้ว')?.kind).toBe('log')
    expect(lami('มาลีไม่เอารถแล้ว')?.kind).toBe('lost')
  })
  it('ดาวน์แสน · รับรถเมื่อวาน · ดอกแพง', () => {
    expect(parsePaySpec('ดาวน์แสนเหลือผ่อนเท่าไหร่ S07', VEHICLES).downPct).toBeCloseTo(9.1, 1)
    expect(parsePaySpec('S07 ดาวน์แสนห้า ผ่อนเท่าไหร่', VEHICLES).downPct).not.toBeCloseTo(9.1, 1)
    expect(parseOpsSpec('มาลีรับรถไปเมื่อวาน')).toBeNull()
    expect(parseOpsSpec('เมื่อวานรับรถกี่คัน')).toMatchObject({ kind: 'delivered' })
    expect(storyTip('บอกว่าดอกแพงไป', { model: 'S07' })).toContain('ดอกเบี้ย S07')
  })
})
