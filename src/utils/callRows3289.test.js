import { describe, it, expect } from 'vitest'
import { followedElsewhere, needsFollow } from './callRows.js'
describe('สายที่ต้องตามต่อ', () => {
  const calls = [{ id: 'a', type: 'missed', followUp: true, followId: 'f1' }, { id: 'b', type: 'inbound', followUp: true, followId: 't1' }, { id: 'c', type: 'missed' }, { id: 'd', type: 'inbound' }]
  it('ปิดนัดหรืองานที่หน้าอื่น = ตามแล้ว', () => expect(followedElsewhere(calls, [{ id: 'f1', status: 'done' }, { id: 't1', status: 'todo' }]).filter(needsFollow).map(c => c.id)).toEqual(['b', 'c']))
})
