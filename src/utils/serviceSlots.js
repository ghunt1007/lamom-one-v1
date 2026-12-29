// (v1.0.3333) คิวช่างตามเวลาที่งานใช้จริง: เดิมกันชนเฉพาะนัดที่เวลาตรงกันเป๊ะ งาน 3 ชม. เริ่ม 09:00 จึงรับนัด 10:00 ช่างคนเดิมได้
export const JOB_HOURS = [[0.5, '30 นาที'], [1, '1 ชั่วโมง'], [1.5, '1 ชั่วโมงครึ่ง'], [2, '2 ชั่วโมง'], [3, '3 ชั่วโมง'], [4, '4 ชั่วโมง'], [8, 'ทั้งวัน']]
/** นัดที่ไม่ได้ระบุเวลา นับ 1 ชั่วโมง */
export const hoursOf = a => Number(a?.hours) > 0 ? Number(a.hours) : 1
const toMin = t => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? +m[1] * 60 + +m[2] : null }
const toTime = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
export const endTime = a => { const s = toMin(a?.time); return s === null ? '' : toTime(Math.min(s + hoursOf(a) * 60, 1439)) }
const FREE = ['cancelled', 'noshow', 'done']

/** ช่วงนี้จองได้ไหม · want = { id, date, time, hours, tech } → { clash, full, peak } */
export function slotCheck(appts = [], want = {}, techs = 0) {
  const s = toMin(want.time), e = s === null ? null : s + hoursOf(want) * 60
  if (s === null || !want.date) return { clash: null, full: false, peak: 0 }
  const hits = appts.filter(a => a.id !== want.id && a.date === want.date && !FREE.includes(a.status) && toMin(a.time) !== null)
    .map(a => ({ a, s: toMin(a.time), e: toMin(a.time) + hoursOf(a) * 60 })).filter(x => x.s < e && x.e > s)
  const peak = Math.max(0, ...[s, ...hits.map(x => x.s).filter(m => m >= s)].map(m => hits.filter(x => x.s <= m && x.e > m).length))
  return { clash: want.tech ? hits.find(x => x.a.tech === want.tech)?.a || null : null, full: techs > 0 && peak >= techs, peak }
}

/** เวลาถัดไปที่ลงได้ในวันเดียวกัน ทีละครึ่งชั่วโมง งานต้องเสร็จไม่เกิน until · ไม่มี = '' */
export function nextFree(appts, want, techs = 0, until = '17:00') {
  const last = toMin(until) - hoursOf(want) * 60
  for (let m = Math.floor((toMin(want.time) ?? 540) / 30) * 30 + 30; m <= last; m += 30) {
    const r = slotCheck(appts, { ...want, time: toTime(m) }, techs)
    if (!r.clash && !r.full) return toTime(m)
  }
  return ''
}

/** ชั่วโมงงานของแต่ละช่างในวันนั้น มากไปน้อย · ยังไม่มอบหมาย = tech '' */
export function techLoad(appts = [], date) {
  const by = {}
  for (const a of appts) if (a.date === date && !['cancelled', 'noshow'].includes(a.status)) { const x = by[a.tech || ''] ||= { tech: a.tech || '', jobs: 0, hours: 0 }; x.jobs++; x.hours += hoursOf(a) }
  return Object.values(by).sort((a, b) => !a.tech - !b.tech || b.hours - a.hours)
}
