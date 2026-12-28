// (v1.0.3288) ช่องซ่อมดูจากใบงานซ่อมจริง (เดิมพิมพ์งานและคิวซ้ำอีกชุด ช่องว่างในหน้านี้ไม่ตรงกับใบงาน)
const IN_BAY = ['diagnosing', 'inprogress', 'waiting_parts', 'qc'], WAIT = ['waiting', 'checkin']
export const DEFAULT_BAYS = ['เบย์ 1', 'เบย์ 2', 'เบย์ 3', 'เบย์ 4', 'เบย์ลิฟต์', 'เบย์ล้าง']
export const bayNames = defs => { const n = (defs || []).filter(b => !b.deleted && b.id).map(b => String(b.id)); return n.length ? n : DEFAULT_BAYS }

export function bayBoard(defs, jobs) {
  const live = (jobs || []).filter(j => !j.deleted), inside = live.filter(j => IN_BAY.includes(j.status)), names = bayNames(defs)
  for (const j of inside) if (j.bay && !names.includes(j.bay)) names.push(j.bay)
  const bays = names.map(id => {
    const def = (defs || []).find(b => b.id === id && !b.deleted), mine = inside.filter(j => j.bay === id)
    // งานที่พิมพ์ไว้ในช่องแบบเดิม ยังต้องเห็นจนกว่าจะกดว่าเสร็จ
    return { id, type: def?.type || '', def: !!def, jobs: mine, old: !mine.length && def?.job ? { job: def.job, car: def.car, tech: def.tech } : null }
  })
  const age = j => String(j.createdAt || '')
  const queue = live.filter(j => WAIT.includes(j.status) || (IN_BAY.includes(j.status) && !j.bay)).sort((a, b) => age(a).localeCompare(age(b)))
  return { bays, queue, free: bays.filter(b => !b.jobs.length && !b.old) }
}
