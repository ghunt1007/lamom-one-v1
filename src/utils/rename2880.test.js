import { describe, it, expect } from 'vitest'
import { parseRenameCmd as P } from './renameCmd.js'
import { parseLamiCommand } from './lamiCommands.js'
import { parseLineCommand } from '../../workers/daily-report.js'
describe('แก้ชื่อลูกค้า', () => {
  it('อ่านประโยค', () => {
    expect(P('แก้ชื่อวิภาเป็นวิภาวรรณ')).toEqual({ q: 'วิภา', firstName: 'วิภาวรรณ' })
    expect(P('เปลี่ยนชื่อ วิภา ใจดี เป็น คุณวิภาวรรณ ใจงาม')).toEqual({ q: 'วิภา ใจดี', firstName: 'วิภาวรรณ', lastName: 'ใจงาม' })
    expect(P('นามสกุลวิภา ใจดี')).toEqual({ q: 'วิภา', lastName: 'ใจดี' })
    expect(P('วิภานามสกุลใจดี')).toEqual({ q: 'วิภา', lastName: 'ใจดี' })
    for (const s of ['วิภานามสกุลอะไร', 'แก้ชื่อไฟล์เป็นรายงาน', 'เปลี่ยนชื่อยังไง', 'วิภาเปลี่ยนรุ่นเป็น S05', 'เปลี่ยนชื่อผู้จองได้ไหม']) expect(P(s)).toBeNull()
  })
  it('LAMI เสนอแก้เฉพาะคนที่ชื่อตรงเป๊ะ', () => {
    const r = parseLamiCommand('แก้ชื่อวิภาเป็นวิภาวรรณ', [{ id: 'a', firstName: 'วิภา', lastName: 'ก' }, { id: 'b', firstName: 'วิภาวรรณ' }], '2026-12-23')
    expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ kind: 'rename', customer: { id: 'a' }, name: { firstName: 'วิภาวรรณ' } })
  })
  it('LINE', () => expect(parseLineCommand('แก้ชื่อวิภาเป็นวิภาวรรณ')).toMatchObject({ type: 'setphone', rename: true, q: 'วิภา' }))
})
