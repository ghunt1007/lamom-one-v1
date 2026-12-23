// (v1.0.2941) ถามข้อมูลที่ได้จากเอกสารที่โยนให้ AI อ่าน: เวร · แผนโพสต์ · เป้าเดือนหน้า · งานจากประชุม · เงินเข้าที่ยังไม่รู้เจ้าของ
// ฟังก์ชันล้วน ใช้ทั้ง LINE + LAMI
const DAYN = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์']
const MON = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
export const SHIFT_TH = { morning: 'เช้า', day: 'กลางวัน', afternoon: 'บ่าย', off: 'หยุด' }
export const POST_TYPES = { post: '📝 โพสต์', story: '📸 สตอรี่', reel: '🎬 คลิปสั้น', email: '📧 อีเมล', blog: '📖 บทความ', ads: '📣 โฆษณา' }
const alive = l => (l || []).filter(x => x && !x.deleted)
const plus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
const wd = d => new Date(d + 'T00:00:00Z').getUTCDay()
const dmy = d => /^\d{4}-\d{2}-\d{2}/.test(String(d || '')) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${Number(d.slice(0, 4)) + 543}` : ''
const baht = n => '฿' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })
const who = s => String(s?.nickname || '').trim() || [s?.firstName, s?.lastName].filter(Boolean).join(' ') || s?.name || ''

// คำบอกวัน → เลื่อนกี่วัน | { wd } | { week } | null
function dayOf(s) {
  if (/มะรืน/.test(s)) return { add: 2 }
  if (/พรุ่งนี้/.test(s)) return { add: 1 }
  if (/(?:สัปดาห์|อาทิตย์)นี้/.test(s)) return { week: 1 }
  const i = DAYN.findIndex(n => new RegExp(`(?:วัน)?${n}(?:บดี)?(?:นี้|หน้า|$|ใคร)`).test(s))
  if (i >= 0) return { wd: i }
  return /วันนี้/.test(s) ? { add: 0 } : null
}
const toDate = (d, today) => d?.wd != null ? plus(today, (d.wd - wd(today) + 7) % 7) : plus(today, d?.add || 0)

/** → { m: 'shift'|'post'|'target'|'meet'|'bankin', … } | null */
export function dutyAsk(q = '') {
  const s = String(q).replace(/\s+/g, '').replace(/(?:ครับ|ค่ะ|คะ|บ้าง|[?？])+$/g, '')
  if (!s || s.length > 50) return null
  if (/(?:เข้า|อยู่|ตาราง|มี)เวร|เวรใคร|เข้ากะ|ตารางกะ/.test(s) && !/บูธ|อีเวนต์|จัดเวร|ทำตาราง|เปลี่ยน|สลับ|แลก/.test(s)) return { m: 'shift', day: dayOf(s) || { add: 0 } }
  // วันนี้ใครมาทำงาน = ดูการลงเวลา ไม่ใช่ตารางเวร
  if (!/วันนี้.*ทำงาน|ทำงานวันนี้/.test(s) && /^ใคร(?:หยุด|มาทำงาน|ทำงาน)(?:วันนี้|พรุ่งนี้|มะรืน)$|^(?:วันนี้|พรุ่งนี้|มะรืน(?:นี้)?)ใคร(?:หยุด|มาทำงาน|ทำงาน)$/.test(s)) return { m: 'shift', day: dayOf(s) }
  if (/(?:แผน|ตาราง|ปฏิทิน)(?:การ)?(?:คอนเทนต์|content|โพสต์|ลงเพจ)|(?:ต้อง|ควร)(?:โพสต์|ลงเพจ|ลงคลิป)(?:อะไร|เรื่องอะไร)|(?:วันนี้|พรุ่งนี้|สัปดาห์นี้|อาทิตย์นี้)(?:ต้อง|จะ)?(?:โพสต์|ลงเพจ)(?:เรื่อง)?อะไร/i.test(s) && !/เขียน|ร่าง|คิด|ทำแผน|วางแผน/.test(s)) return { m: 'post', day: dayOf(s) || (/ต้อง|ควร/.test(s) ? { add: 0 } : { week: 1 }) }
  if (/^(?:เป้า(?:ขาย|ส่งมอบ|ร้าน)?เดือนหน้า|เดือนหน้าเป้า|เดือนหน้าต้องขาย)(?:กี่คัน|เท่าไหร่|เท่าไร|ของร้าน)*$/.test(s)) return { m: 'target' }
  if (/(?:งาน|เรื่อง)(?:ที่)?(?:ได้|สั่ง|มอบหมาย|ค้าง)?(?:มา)?จาก(?:การ|ที่)?ประชุม|ประชุมสั่งอะไร|มอบหมายในประชุม/.test(s)) return { m: 'meet' }
  if (/(?:เงิน|ยอด)(?:ที่)?(?:โอน)?เข้า(?:บัญชี)?(?:ที่)?(?:ยัง)?ไม่(?:รู้|ทราบ)(?:ว่า)?(?:เป็น)?(?:ของ)?(?:ใคร|เจ้าของ)|(?:กระทบยอด|จับคู่เงิน)(?:ธนาคาร|บัญชี)?(?:ค้าง|เหลือ|ยัง)|เงินเข้า(?:ที่)?ยังไม่(?:จับคู่|กระทบ)/.test(s)) return { m: 'bankin' }
  return null
}

const byDay = (rows, key) => { const g = new Map(); for (const r of rows) { const k = r[key]; if (!g.has(k)) g.set(k, []); g.get(k).push(r) } return [...g].sort((a, b) => a[0] < b[0] ? -1 : 1) }
const head = d => `${DAYN[wd(d)]} ${dmy(d)}`

export function dutyAnswer({ m, day } = {}, d = {}, today = '') {
  const from = day?.week ? today : toDate(day, today), to = day?.week ? plus(today, 6) : from
  if (m === 'shift') {
    const staff = new Map(alive(d.staff).map(s => [s.id, who(s)]))
    const rows = alive(d.shift_schedules).filter(r => r.date >= from && r.date <= to && staff.get(r.staffId))
    const off = alive(d.leave_requests).filter(l => l.status === 'approved' && String(l.from || '') <= to && String(l.to || l.from || '') >= from)
    const leave = off.length ? `\n🏖 ลา: ${off.slice(0, 8).map(l => l.staff).join(', ')}` : ''
    if (!rows.length) return { n: 0, text: `🕘 ${day?.week ? '7 วันนี้' : head(from)} ยังไม่มีตารางเวรในแอป${leave}\n💡 ถ่ายรูปตารางเวรโยนให้ AI อ่าน ระบบลงให้ทุกคน` }
    return { n: rows.length, text: ['🕘 ตารางเวร', ...byDay(rows, 'date').map(([k, l]) => { const g = {}; l.forEach(r => (g[r.shift] ||= []).push(staff.get(r.staffId))); return `${head(k)}\n${Object.keys(SHIFT_TH).filter(x => g[x]).map(x => `• ${SHIFT_TH[x]}: ${g[x].join(', ')}`).join('\n')}` })].join('\n') + leave }
  }
  if (m === 'post') {
    const all = alive(d.content_calendar).filter(r => r.status !== 'published' && /^\d{4}-/.test(String(r.publishDate || '')))
    const rows = all.filter(r => r.publishDate >= from && r.publishDate <= to), late = all.filter(r => r.publishDate < today && r.publishDate >= plus(today, -7)), next = all.filter(r => r.publishDate > to).sort((a, b) => a.publishDate < b.publishDate ? -1 : 1)[0]
    const line = r => `• ${POST_TYPES[r.type] || '📝'} ${r.title}${(r.platforms || []).length ? ` (${r.platforms.join(', ')})` : ''}${r.time ? ` ${r.time} น.` : ''}${r.author && r.author !== 'ทีมการตลาด' ? ` — ${r.author}` : ''}${r.caption ? `\n   ${String(r.caption).slice(0, 160)}` : ''}`
    const tail = [late.length ? `⚠️ เลยวันแล้วยังไม่ลง ${late.length} ชิ้น: ${late.slice(0, 3).map(r => r.title).join(' · ')}` : '', !rows.length && next ? `ชิ้นถัดไป ${dmy(next.publishDate)}: ${next.title}` : ''].filter(Boolean)
    if (!rows.length) return { n: 0, text: [`🗓️ ${day?.week ? '7 วันนี้' : head(from)} ไม่มีโพสต์ในแผน`, ...tail, all.length ? '' : '💡 โยนรูปหรือไฟล์แผนคอนเทนต์ให้ AI อ่าน ระบบลงปฏิทินให้'].filter(Boolean).join('\n') }
    return { n: rows.length, text: [`🗓️ โพสต์ในแผน ${rows.length} ชิ้น`, ...byDay(rows, 'publishDate').map(([k, l]) => `${head(k)}\n${l.map(line).join('\n')}`), ...tail].join('\n') }
  }
  if (m === 'target') {
    const mo = Number(today.slice(5, 7)) % 12, y = Number(today.slice(0, 4)) + (mo === 0 ? 1 : 0), ym = `${y}-${String(mo + 1).padStart(2, '0')}`, name = `${MON[mo]} ${y + 543}`
    const units = Number(alive(d.sales_budgets).find(b => Number(b.year) === y)?.units?.[mo]) || 0
    const per = Object.entries(alive(d.sales_targets).find(r => (r.month || r.id) === ym)?.targets || {}).filter(([, n]) => Number(n) > 0).sort((a, b) => b[1] - a[1])
    if (!units && !per.length) return { n: 0, text: `🎯 ยังไม่ได้ตั้งเป้า ${name}\n💡 โยนใบเป้าจากแบรนด์ให้ AI อ่าน หรือใส่ที่หน้าเป้าทั้งปี` }
    return { n: units || per.length, text: [`🎯 เป้า ${name}${units ? `: ${units} คัน` : ''}`, ...per.slice(0, 15).map(([n, v]) => `• ${n} ${v} คัน`), units && per.length && per.reduce((a, x) => a + Number(x[1]), 0) < units ? `⚠️ แบ่งให้เซลส์แล้ว ${per.reduce((a, x) => a + Number(x[1]), 0)} คัน ยังขาดอีก ${units - per.reduce((a, x) => a + Number(x[1]), 0)}` : ''].filter(Boolean).join('\n') }
  }
  if (m === 'meet') {
    const rows = alive(d.tasks).filter(t => /^จากประชุม/.test(String(t.desc || '')) && !['done', 'completed', 'cancelled'].includes(t.status)).sort((a, b) => String(a.dueDate || '9').localeCompare(String(b.dueDate || '9')))
    if (!rows.length) return { n: 0, text: '🗒️ ไม่มีงานค้างจากประชุม 👍\n💡 ถ่ายรูปกระดานหรือโยนบันทึกประชุมให้ AI ระบบแตกงานให้แต่ละคน' }
    return { n: rows.length, text: [`🗒️ งานค้างจากประชุม ${rows.length} งาน`, ...rows.slice(0, 15).map(t => `• ${String(t.title || '').replace(/^📌\s*/, '')}${t.assignedTo ? ` — ${t.assignedTo}` : ''}${t.dueDate ? ` · ${t.dueDate < today ? '🔴 เลยกำหนด ' : 'ภายใน '}${dmy(t.dueDate)}` : ''}`), rows.length > 15 ? `…และอีก ${rows.length - 15} งาน` : ''].filter(Boolean).join('\n') }
  }
  if (m === 'bankin') {
    const all = alive(d.bank_transactions), rows = all.filter(r => Number(r.amount) > 0 && !r.matched).sort((a, b) => String(b.date).localeCompare(String(a.date)))
    if (!all.length) return { n: 0, text: '🏧 ยังไม่มีรายการเดินบัญชีในแอป\n💡 โยนไฟล์หรือรูป Statement ของร้านให้ AI อ่าน' }
    if (!rows.length) return { n: 0, text: '🏧 เงินเข้าทุกรายการรู้เจ้าของแล้ว 👍' }
    return { n: rows.length, text: [`🏧 เงินเข้าที่ยังไม่ได้จับคู่ ${rows.length} รายการ รวม ${baht(rows.reduce((a, r) => a + Number(r.amount), 0))}`, ...rows.slice(0, 12).map(r => `• ${dmy(r.date)} ${baht(r.amount)}${r.desc ? ` · ${r.desc}` : ''}`), rows.length > 12 ? `…และอีก ${rows.length - 12} รายการ` : ''].filter(Boolean).join('\n') }
  }
  return null
}
