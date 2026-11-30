import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { opsFollowUps } from './opsQuestions.js'

describe('opsFollowUps (v1.0.1680)', () => {
  it('never returns an empty suggestion button', () => {
    const src = readFileSync(new URL('./opsQuestions.js', import.meta.url), 'utf8')
    const kinds = [...new Set([...src.matchAll(/kind: '([a-z]+)'/g)].map(x => x[1])), 'sellerdlv', 'dlvmonth']
    expect(kinds.length).toBeGreaterThan(50)
    for (const k of kinds) {
      const f = opsFollowUps({ kind: k })
      expect(f.length, k).toBeGreaterThan(0)
      for (const x of f) expect(typeof x === 'string' && x.trim().length > 0, k).toBe(true)
    }
  })
})
