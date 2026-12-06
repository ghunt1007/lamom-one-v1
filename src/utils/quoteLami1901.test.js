import { describe, it, expect } from 'vitest'
import { parseOpsSpec } from './opsQuestions.js'
describe('LAMI quote result (v1.0.1901)', () => {
  it('routes like LINE', () => {
    expect(parseOpsSpec('ใบเสนอ วิภา ตกลง')).toMatchObject({ kind: 'quoteresultcmd', act: 'accept', q: 'วิภา' })
    expect(parseOpsSpec('ใบเสนอ วิภา ไม่เอา แพง')).toMatchObject({ kind: 'quoteresultcmd', act: 'reject', reason: 'ราคาสูงไป' })
    expect(parseOpsSpec('ใบเสนอ วิภา ต่ออายุ')).toMatchObject({ kind: 'quoteresultcmd', act: 'extend' })
    expect(parseOpsSpec('ใบเสนอราคาค้างอยู่กี่ใบ')?.kind).not.toBe('quoteresultcmd')
  })
})
import { maybeQuoteQuestion } from './quoteQuestions.js'
import { parseLamiCommand } from './lamiCommands.js'
describe('quote result is not a question/create command (v1.0.1901)', () => {
  it('excluded', () => {
    expect(maybeQuoteQuestion('ใบเสนอ วิภา ตกลง')).toBe(false)
    expect(maybeQuoteQuestion('ใบเสนอราคา วิภา ไม่เอา แพง')).toBe(false)
    expect(maybeQuoteQuestion('ใบเสนอราคาค้างอยู่กี่ใบ')).toBe(true)
  })
})
describe('LAMI command does not open the create form for a result (v1.0.1901)', () => {
  it('no quote command', () => {
    const cs = [{ id: 'c1', firstName: 'วิภา', phone: '0811111111' }]
    expect((parseLamiCommand('ใบเสนอราคา วิภา ตกลง', cs, '2026-12-06') || [])[0]?.kind).not.toBe('quote')
    expect(parseLamiCommand('ทำใบเสนอราคาให้วิภา', cs, '2026-12-06')[0].kind).toBe('quote')
  })
})
