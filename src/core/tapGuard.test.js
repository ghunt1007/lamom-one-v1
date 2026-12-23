import { describe, it, expect } from 'vitest'
import { noteTap, guardCreate, isBusy, initTapGuard } from './tapGuard.js'
const tick = () => new Promise(r => setTimeout(r, 1))
describe('tapGuard (v1.0.2758)', () => {
  it('button is busy until its create finishes or fails', async () => {
    const b = {}; let ok, bad
    noteTap(b); guardCreate(new Promise(r => { ok = r })); const p = guardCreate(new Promise((_, r) => { bad = r })); p.catch(() => {})
    expect(isBusy(b)).toBe(true); ok(); await tick(); expect(isBusy(b)).toBe(true); bad(new Error('x')); await tick(); expect(isBusy(b)).toBe(false)
  })
  it('background creates long after a tap do not lock the button', () => {
    const b = {}; noteTap(b, 1000); guardCreate(new Promise(() => {}), 9000); expect(isBusy(b)).toBe(false)
  })
  it('blocks the second tap only', async () => {
    let h; let blocked = 0, stopped = 0; const btn = {}
    initTapGuard({ addEventListener: (_, f) => { h = f } }, () => blocked++)
    const ev = () => ({ target: { closest: () => btn }, preventDefault() {}, stopImmediatePropagation: () => stopped++ })
    h(ev()); let ok; guardCreate(new Promise(r => { ok = r })); h(ev()); expect([blocked, stopped]).toEqual([1, 1])
    ok(); await tick(); h(ev()); expect(blocked).toBe(1)
  })
})
