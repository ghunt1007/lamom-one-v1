import { describe, it, expect } from 'vitest'
import { fiveSRows, fiveSAvg } from './fiveS.js'
const S = n => ({ s1: n, s2: n, s3: n, s4: n, s5: n })
describe('ตรวจ 5ส', () => {
  it('พื้นที่ที่ยังไม่เคยตรวจไม่ฉุดคะแนนเฉลี่ย', () => {
    const r = fiveSRows([{ id: 'a', scores: S(0), lastAudit: '2026-12-29' }, { id: 'b', scores: S(4), lastAudit: '2026-12-20', history: [{ scores: S(3) }, { scores: S(4) }] }, { id: 'c', scores: S(3), lastAudit: '2026-12-01' }, { id: 'd' }], { due: '2026-12-15' })
    expect(r.avg).toBe(3.5); expect(r.low).toBe(1); expect(r.due).toBe(3)
    expect(r.rows.find(x => x.id === 'a').lastAudit).toBe(''); expect(r.rows.find(x => x.id === 'b').diff).toBe(1); expect(fiveSAvg(null)).toBeNull()
  })
})
