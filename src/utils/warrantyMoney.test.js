import { describe, it, expect } from 'vitest'
import { unclaimedJobs, claimWait, claimGot } from './warrantyMoney.js'

const T = '2026-12-29', j = (id, x = {}) => ({ id, jobNo: 'JC-' + id, plate: 'กข ' + id, type: 'warranty', status: 'done', doneAt: '2026-12-10', ...x })
describe('เงินเคลมค่าย', () => {
  it('งานรับประกันที่เสร็จแล้วแต่ไม่มีเคลม', () => {
    const jobs = [j(1), j(2), j(3), j(4, { type: 'service' }), j(5, { status: 'inprogress' }), j(6, { noClaim: true }), j(7, { doneAt: '2026-01-01' })]
    const claims = [{ jobNo: 'JC-2' }, { plate: 'กข-3', submitted: '2026-12-15' }, { plate: 'กข1', submitted: '2026-06-01' }]
    expect(unclaimedJobs(jobs, claims, T).map(x => [x.job.id, x.days])).toEqual([[1, 19]])
  })
  it('รอค่ายกี่วัน และยอดที่ได้จริง', () => {
    expect(claimWait({ status: 'submitted', submitted: '2026-11-29' }, T)).toBe(30)
    expect(claimWait({ status: 'approved', submitted: '2026-11-01', approvedAt: '2026-12-28' }, T)).toBe(1)
    expect(claimWait({ status: 'reimbursed', submitted: '2026-11-01' }, T)).toBe(null)
    expect([claimGot({ reimbursedAmount: 0 }, 500), claimGot({}, 500), claimGot({ reimbursedAmount: 400 }, 500)]).toEqual([0, 500, 400])
  })
})
