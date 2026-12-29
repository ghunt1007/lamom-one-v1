// (v1.0.3311) แผนงานขาย: สถานะคิดจากกำหนดจริง เลยกำหนดขึ้นก่อน เสร็จแล้วอยู่ท้าย
const RANK = { overdue: 0, today: 1, doing: 2, todo: 3, done: 4 }, PRI = { high: 0, medium: 1, low: 2 }
export const planState = (r, today) => r.status === 'done' ? 'done' : r.dueDate && r.dueDate < today ? 'overdue' : r.dueDate === today ? 'today' : r.status === 'doing' ? 'doing' : 'todo'
export function sortPlans(rows, today) {
  return rows.map(r => ({ ...r, _st: planState(r, today) })).sort((a, b) => RANK[a._st] - RANK[b._st]
    || (a._st === 'done' ? String(b.doneAt || b.dueDate || '').localeCompare(String(a.doneAt || a.dueDate || '')) : String(a.dueDate || '9').localeCompare(String(b.dueDate || '9')) || (PRI[a.priority] ?? 1) - (PRI[b.priority] ?? 1)))
}
