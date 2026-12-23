import { describe, it, expect } from 'vitest'
import { parseDocReply, resultFromHistory, defaultSavePlan } from './docReader.js'
import { cleanDates, datesTasks, datesText, dueTasksText } from './docDates.js'
const today = '2026-12-23'
const r = parseDocReply(JSON.stringify({ category: 'campaign', title: 'แคมเปญ ม.ค.', summary: 's', dates: [{ what: 'ส่งเอกสารเคลม', date: '05/01/2570' }, { what: 'ประชุมเซลส์', date: '2026-12-25', time: '10:00' }, { what: 'เก่า', date: '2026-12-01' }, { what: 'ประชุมเซลส์', date: '2026-12-25' }, { what: '', date: '2026-12-26' }] }))
describe('วันกำหนดจากเอกสาร', () => {
  it('อ่าน พ.ศ. เรียงวัน ตัดซ้ำ', () => expect(r.dates.map(d => d.date)).toEqual(['2026-12-01', '2026-12-25', '2027-01-05']))
  it('ลงงานเฉพาะวันที่ยังไม่ถึง ไม่ซ้ำของเดิม', () => {
    const t = datesTasks(r, { today, who: 'เอ' })
    expect(t).toHaveLength(2); expect(t[0]).toMatchObject({ title: '📌 ประชุมเซลส์ (10:00 น.)', dueDate: '2026-12-25', assignedTo: 'เอ', status: 'todo' })
    expect(datesTasks(r, { today, who: 'เอ', existing: t })).toEqual([])
    expect(datesText(r, today)).toMatch(/25\/12\/2569 10:00 น\. — ประชุมเซลส์/)
  })
  it('เอกสารลูกค้าไม่มีวันกำหนด · เปิดต่อจากประวัติได้', () => {
    expect(cleanDates([{ what: 'x', date: '2026-12-25' }], 'customer_doc')).toEqual([])
    expect(resultFromHistory({ category: 'campaign', pending: { dates: r.dates } }).dates).toHaveLength(3)
    expect(defaultSavePlan(r).dates).toBe(true); expect('dates' in defaultSavePlan({ category: 'knowledge' })).toBe(false)
  })
  it('LINE งาน: เฉพาะของคนนี้ ถึงพรุ่งนี้', () => {
    const t = [{ title: 'ก', dueDate: '2026-12-22', assignedTo: 'เอ' }, { title: 'ข', dueDate: '2026-12-24', assignedTo: 'เอ' }, { title: 'ค', dueDate: '2026-12-30', assignedTo: 'เอ' }, { title: 'ง', dueDate: today, assignedTo: 'บี' }, { title: 'จ', dueDate: today, assignedTo: 'เอ', status: 'done' }]
    expect(dueTasksText(t, { today, name: 'เอ' })).toMatch(/2 งาน[\s\S]*ก — ⚠️[\s\S]*ข — พรุ่งนี้$/)
  })
})
