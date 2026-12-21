import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
describe('v1.0.2722 LINE accessory price question', () => {
  it('routes to acc', () => {
    expect(parseLineCommand('ฟิล์มราคาเท่าไหร่')).toMatchObject({ type: 'acc', all: false })
    expect(parseLineCommand('ของแต่งมีอะไรบ้าง')).toMatchObject({ type: 'acc', all: true })
    expect(parseLineCommand('โปรแถมฟิล์มไหม')?.type).not.toBe('acc')
  })
})
