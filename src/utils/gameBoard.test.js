import { describe, it, expect } from 'vitest'
import { missionRows, streakOf, rankBoard, levelOf } from './gameBoard.js'
const E = (sourceCollection, sourceId, d, x) => ({ sourceCollection, sourceId, createdAt: `${d}T03:00:00Z`, points: 10, userName: 'ก', ...x })
describe('แต้มและภารกิจ', () => {
  const ev = [E('comm_logs', '1', '2026-12-29'), E('comm_logs', '1', '2026-12-29'), E('followups', '2', '2026-12-28'), E('bookings', 'b', '2026-12-28', { reason: '🚗 ส่งมอบรถสำเร็จ' })]
  it('นับจากงานจริงของคนนั้น ไม่นับซ้ำ', () => {
    const [w, d] = missionRows([{ id: 'd', measure: 'contact', target: 2, period: 'daily' }, { id: 'w', measure: 'contact', target: 2, period: 'weekly' }, { id: 'x', title: 'เก่า', done: true }], ev, '2026-12-29')
    expect([w.id, w.count, w.done, w.key]).toEqual(['w', 2, true, 'w|2026-12-28']); expect([d.count, d.done]).toEqual([1, false])
    expect(missionRows([{ id: 'w', measure: 'contact', target: 2, period: 'weekly' }], [...ev, E('daily_missions', 'w|2026-12-28', '2026-12-29')], '2026-12-29')[0].claimed).toBe(true)
  })
  it('วันติดต่อกันไม่ขาดเพราะวันนี้ยังไม่ทำ', () => { expect(streakOf(ev, '2026-12-29')).toBe(2); expect(streakOf(ev, '2026-12-30')).toBe(2); expect(streakOf(ev, '2026-12-31')).toBe(0) })
  it('อันดับตามช่วงเดียวกัน แต้มเท่ากันอันดับเท่ากัน', () => {
    const r = rankBoard({ today: '2026-12-29', events: [...ev, E('tasks', 't', '2026-12-01', { userName: 'ข', points: 40 }), E('tasks', 't', '2026-11-01', { userName: 'ค' })], sales: [{ delivered: true, salesName: 'ก', soldDate: '2026-12-02' }, { delivered: true, salesName: 'ก', soldDate: '2026-11-02' }] })
    expect(r.map(x => [x.name, x.rank, x.cars])).toEqual([['ก', 1, 1], ['ข', 1, 0]])
  })
  it('ระดับ', () => expect(levelOf(1500)).toMatchObject({ no: 2, left: 1500, pct: 25 }))
})
