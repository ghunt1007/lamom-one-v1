// (v1.0.3342) อาการ สาเหตุ วิธีแก้: จดครั้งเดียวตอนซ่อมเสร็จ ใช้ต่อในใบเคลม ใบงาน ประวัติรถ และเป็นคำใบ้ให้ช่างคันต่อไป · ไฟล์ล้วน
const clean = s => String(s || '').toLowerCase().replace(/ลูกค้าแจ้งว่า|ลูกค้าแจ้ง|อาการ|ตรวจ(?:เช็[คก]|สอบ)?|เช็[คก]/g, '').replace(/[^\u0E00-\u0E7Fa-z0-9]/g, '')
const grams = s => { const t = clean(s), g = new Set(); for (let i = 0; i + 3 <= t.length; i++) g.add(t.slice(i, i + 3)); return g }
const model = j => clean(`${j.brand || ''}${j.model || ''}`)

/** งานที่ควรจดสาเหตุ: งานซ่อม ไม่ใช่เช็กระยะ */
export const needsNote = j => j?.type !== 'service' && !/^\s*เช็[คก]\s*ระยะ/.test(j?.desc || '') && !j?.cause && !j?.fix
/** ข้อความรวมสำหรับใบเคลมและประวัติ */
export const repairText = j => [j?.cause && `สาเหตุ: ${j.cause}`, j?.fix && `วิธีแก้: ${j.fix}`].filter(Boolean).join('\n')

/** รถรุ่นเดียวกันที่เคยซ่อมอาการคล้ายกันและจดวิธีแก้ไว้ เรียงจากคล้ายที่สุด */
export function similarFixes(j, jobs = [], max = 2) {
  const mine = grams(j?.desc), m = model(j || {})
  if (mine.size < 3 || !m) return []
  return jobs.filter(x => x && !x.deleted && x.id !== j.id && x.fix && model(x) === m).map(x => {
    const g = grams(x.desc); let hit = 0
    for (const k of g) if (mine.has(k)) hit++
    return { job: x, score: g.size ? hit / Math.min(g.size, mine.size) : 0 }
  }).filter(x => x.score >= 0.45).sort((a, b) => b.score - a.score || String(b.job.doneAt || '').localeCompare(String(a.job.doneAt || ''))).slice(0, max).map(x => x.job)
}
