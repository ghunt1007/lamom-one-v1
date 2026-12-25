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
  if (/เดือนหน้า/.test(s)) return { month: 2 } // (v1.0.3162) ทั้งเดือนหน้า
  if (/เดือนนี้/.test(s)) return { month: 1 } // ถึงสิ้นเดือน
  if (/(?:สัปดาห์|(?<!วัน)อาทิตย์)หน้า/.test(s)) return { week: 2 } // (v1.0.3156) 7 วันถัดจากสัปดาห์นี้
  if (/(?:สัปดาห์|(?<!วัน)อาทิตย์)นี้/.test(s)) return { week: 1 } // (v1.0.3127) "วันอาทิตย์นี้" = วันอาทิตย์ ไม่ใช่ทั้งสัปดาห์
  const i = DAYN.findIndex(n => new RegExp(`(?:วัน)?${n}(?:บดี)?(?:นี้|หน้า|$|ใคร)`).test(s))
  if (i >= 0) return { wd: i }
  return /วันนี้/.test(s) ? { add: 0 } : null
}
const toDate = (d, today) => d?.wd != null ? plus(today, (d.wd - wd(today) + 7) % 7) : plus(today, d?.add || 0)

// (v1.0.3115) ชื่อเดือน (ไม่บอกปี) → เดือนข้างหน้าที่ใกล้สุด: ธันวาถาม "มกรา" = มกราปีหน้า · เดือนนี้/เดือนที่ผ่านไปแล้ว (ระบุปี) = null (ให้สรุปยอดตอบ)
const MON_KEY = ['มกรา', 'กุมภา', 'มีนา', 'เมษา', 'พฤษภา', 'มิถุนา', 'กรกฎา', 'สิงหา', 'กันยา', 'ตุลา', 'พฤศจิกา', 'ธันวา'], MON_AB = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
export function futureMonth(word, be = '', today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)) {
  const i = Math.max(MON_KEY.indexOf(word), MON_AB.indexOf(word))
  if (i < 0) return null
  const cy = Number(today.slice(0, 4)), cm = Number(today.slice(5, 7)) - 1
  const y = be ? Number(be) - 543 : i >= cm ? cy : cy + 1
  const ym = `${y}-${String(i + 1).padStart(2, '0')}`
  return ym > today.slice(0, 7) ? ym : null
}
/** → { m: 'shift'|'post'|'target'|'meet'|'bankin', … } | null */
// (v1.0.3114) วันเกิดพนักงานเก็บใน staff_pii (doc id = staff id) ไม่ใช่ staff — ผสานก่อนตอบ
export function withPii(staff = [], pii = []) {
  const m = new Map((pii || []).filter(Boolean).map(p => [p.id, p]))
  return (staff || []).map(s => (m.get(s?.id)?.birthDate ? { ...s, birthDate: m.get(s.id).birthDate } : s))
}
export function dutyAsk(q = '') {
  const s = String(q).replace(/\s+/g, '').replace(/(?:ครับ|ค่ะ|คะ|บ้าง|[?？])+$/g, '')
  if (!s || s.length > 50) return null
  if (/(?:เข้า|อยู่|ตาราง|มี)เวร|เวรใคร|เข้ากะ|ตารางกะ/.test(s) && !/บูธ|อีเวนต์|จัดเวร|ทำตาราง|เปลี่ยน|สลับ|แลก/.test(s)) return { m: 'shift', day: dayOf(s) || { add: 0 } }
  // วันนี้ใครมาทำงาน = ดูการลงเวลา ไม่ใช่ตารางเวร
  if (/^ใคร(?:หยุด|มาทำงาน|ทำงาน|เข้างาน|อยู่ร้าน)(?:วัน)?(?:อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์)(?:นี้|หน้า)?$|^(?:วัน)?(?:อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์)(?:นี้|หน้า)?ใคร(?:หยุด|มาทำงาน|ทำงาน|เข้างาน|อยู่ร้าน)$/.test(s)) return { m: 'shift', day: dayOf(s) || { add: 1 } } // (v1.0.3127) "พรุ่งนี้ใครเข้างาน" ยังเป็นคำถามคนลา (leave)
  if (!/วันนี้.*ทำงาน|ทำงานวันนี้/.test(s) && /^ใคร(?:หยุด|มาทำงาน|ทำงาน)(?:วันนี้|พรุ่งนี้|มะรืน)$|^(?:วันนี้|พรุ่งนี้|มะรืน(?:นี้)?)ใคร(?:หยุด|มาทำงาน|ทำงาน)$/.test(s)) return { m: 'shift', day: dayOf(s) }
  if (/^(?:โพสต์|คอนเทนต์|content)(?:ที่)?(?:ต้อง|จะ|ควร)?(?:ลง|โพสต์)?(?:วันนี้|พรุ่งนี้|สัปดาห์นี้|อาทิตย์นี้)(?:มี)?(?:อะไร)?(?:บ้าง)?$|^(?:วันนี้|พรุ่งนี้)(?:ต้อง|จะ)?ลง(?:โพสต์|คอนเทนต์)(?:เรื่อง)?อะไร|(?:แผน|ตาราง|ปฏิทิน)(?:การ)?(?:คอนเทนต์|content|โพสต์|ลงเพจ)|(?:ต้อง|ควร)(?:โพสต์|ลงเพจ|ลงคลิป)(?:อะไร|เรื่องอะไร)|(?:วันนี้|พรุ่งนี้|สัปดาห์นี้|อาทิตย์นี้)(?:ต้อง|จะ)?(?:โพสต์|ลงเพจ)(?:เรื่อง)?อะไร/i.test(s) && !/เขียน|ร่าง|คิด|ทำแผน|วางแผน/.test(s)) return { m: 'post', day: dayOf(s) || (/ต้อง|ควร/.test(s) ? { add: 0 } : { week: 1 }) }
  // (v1.0.3115) "ฉันมีเป้าเดือนหน้ากี่คัน" / "เป้าของฉันเดือนหน้า" → เป้าของตัวเอง · "เป้าเดือนมกรา" / "เป้า ก.พ. 2570" → เดือนข้างหน้าที่ระบุ
  { const me = /^(?:ฉัน|ผม|หนู)|(?:ของ)(?:ฉัน|ผม|หนู)|(?:ฉัน|ผม|หนู)(?:มี|ได้)เป้า/.test(s)
    const t = s.replace(/(?:ของ)?(?:ฉัน|ผม|หนู)(?:มี|ได้)?/g, '')
    if (/^(?:เป้า(?:ขาย|ส่งมอบ|ร้าน)?เดือนหน้า|เดือนหน้าเป้า|เดือนหน้าต้องขาย)(?:กี่คัน|เท่าไหร่|เท่าไร|ของร้าน)*$/.test(t)) return me ? { m: 'target', me: true } : { m: 'target' }
    const nm = t.match(/^เป้า(?:ขาย|ส่งมอบ|ร้าน)?(?:เดือน)?(มกรา|กุมภา|มีนา|เมษา|พฤษภา|มิถุนา|กรกฎา|สิงหา|กันยา|ตุลา|พฤศจิกา|ธันวา|ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.)(?:คม|ยน|พันธ์)?(?:ปี)?(25\d\d)?(?:กี่คัน|เท่าไหร่|เท่าไร|ของร้าน)*$/)
    if (nm) { const ym = futureMonth(nm[1], nm[2]); if (ym) return { m: 'target', ym, ...(me ? { me: true } : {}) } } }
  // (v1.0.3097) "เป้าปีหน้าเท่าไหร่" · "เป้าปี 2570" · "ปีหน้าต้องขายกี่คัน" → เป้าทั้งปีจากหน้าเป้าทั้งปี (sales_budgets)
  { const y = s.match(/^(?:เป้า(?:ขาย|ส่งมอบ|ร้าน)?(?:ทั้ง)?ปี(หน้า|25\d\d)|ปี(หน้า|25\d\d)(?:ทั้งปี)?(?:เป้า|ต้องขาย|ต้องส่งมอบ))(?:ทั้งปี)?(?:กี่คัน|เท่าไหร่|เท่าไร|ของร้าน|เท่าไร่)*$/)
    if (y) { const v = y[1] || y[2]; if (v === 'หน้า') return { m: 'ytarget', year: 'next' }; if (Number(v) - 543 > new Date(Date.now() + 7 * 3600e3).getUTCFullYear()) return { m: 'ytarget', year: Number(v) - 543 } } } // ปีนี้/ปีก่อน = สรุปยอดเทียบเป้า (monthBrief)
  // (v1.0.3098) "ใครใกล้ครบปีทำงาน" · "ใครครบ 1 ปีเดือนนี้" · "อายุงานใครนานสุด" — จาก staff.startDate (ครบ 1 ปีได้สิทธิ์พักร้อน)
  // (v1.0.3111) "ฉันหยุดวันไหน" · "วันหยุดของฉัน" → หยุดประจำสัปดาห์ + ลาที่อนุมัติแล้ว (LAMI กรองเหลือ staff ของคนที่ล็อกอิน)
  if (/^(?:ฉัน|ผม|หนู)(?:ได้)?หยุด(?:ประจำ)?(?:สัปดาห์|อาทิตย์)?(?:วันไหน|วันอะไร|เมื่อไหร่|เมื่อไร)$|^วันหยุด(?:ประจำสัปดาห์)?(?:ของ)?(?:ฉัน|ผม|หนู)(?:วันไหน|วันอะไร)?$/.test(s)) return { m: 'myoff' }
  // (v1.0.3110) "ฉันทำงานมากี่ปี" · "อายุงานของฉัน" → ของตัวเอง (LAMI กรองเหลือ staff ของคนที่ล็อกอิน)
  if (/^(?:ฉัน|ผม|หนู|เรา)(?:ทำงาน(?:ที่นี่|มา)?(?:ได้)?(?:กี่ปี|นานเท่าไหร่|นานแค่ไหน|กี่เดือน)|อายุงาน(?:กี่ปี|เท่าไหร่)?)$|^อายุงาน(?:ของ)?(?:ฉัน|ผม|หนู)(?:กี่ปี|เท่าไหร่)?$/.test(s)) return { m: 'tenure', me: true }
  if (/อายุงาน|ครบ(?:\d+)?ปี(?:ทำงาน|การทำงาน)?|ทำงานมานาน|ครบรอบ(?:ทำงาน|เข้างาน)|ทำงานนานสุด/.test(s) && /ใคร|พนักงาน|ทีม|คนไหน/.test(s) && !/ลูกค้า|ซื้อรถ|รับรถ|ออกรถ/.test(s)) return { m: 'tenure', rank: /นานสุด|มากสุด|เยอะสุด|นานที่สุด|เรียง/.test(s) }
  // (v1.0.3097) "พนักงานวันเกิดเดือนนี้" · "ใครในทีมวันเกิดเดือนหน้า" — วันเกิดพนักงาน (ไม่ใช่ลูกค้า)
  if (/วันเกิด|เกิดเดือน/.test(s) && /พนักงาน|ในทีม|ทีมเรา|ทีมงาน|เพื่อนร่วมงาน|ลูกน้อง/.test(s) && !/ลูกค้า/.test(s)) return { m: 'bday', next: /เดือนหน้า/.test(s) }
  if (/(?:งาน|เรื่อง)(?:ที่)?(?:ได้|สั่ง|มอบหมาย|ค้าง)?(?:มา)?จาก(?:การ|ที่)?ประชุม|ประชุมสั่งอะไร|มอบหมายในประชุม/.test(s)) return { m: 'meet' }
  if (/(?:เงิน|ยอด)(?:ที่)?(?:โอน)?เข้า(?:บัญชี)?(?:ที่)?(?:ยัง)?ไม่(?:รู้|ทราบ)(?:ว่า)?(?:เป็น)?(?:ของ)?(?:ใคร|เจ้าของ)|(?:กระทบยอด|จับคู่เงิน)(?:ธนาคาร|บัญชี)?(?:ค้าง|เหลือ|ยัง)|เงินเข้า(?:ที่)?ยังไม่(?:จับคู่|กระทบ)/.test(s)) return { m: 'bankin' }
  return null
}

const byDay = (rows, key) => { const g = new Map(); for (const r of rows) { const k = r[key]; if (!g.has(k)) g.set(k, []); g.get(k).push(r) } return [...g].sort((a, b) => a[0] < b[0] ? -1 : 1) }
const head = d => `${DAYN[wd(d)]} ${dmy(d)}`

export function dutyAnswer({ m, day } = {}, d = {}, today = '') {
  const mEnd = ym => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) }
  const nextYm = (() => { const [y, m] = today.slice(0, 7).split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}` })()
  const from = day?.month ? (day.month === 2 ? nextYm + '-01' : today) : day?.week ? plus(today, day.week === 2 ? 7 : 0) : toDate(day, today)
  const to = day?.month ? mEnd(day.month === 2 ? nextYm : today.slice(0, 7)) : day?.week ? plus(from, 6) : from
  if (m === 'shift') {
    const staff = new Map(alive(d.staff).map(s => [s.id, who(s)]))
    const rows = alive(d.shift_schedules).filter(r => r.date >= from && r.date <= to && staff.get(r.staffId))
    const off = alive(d.leave_requests).filter(l => l.status === 'approved' && String(l.from || '') <= to && String(l.to || l.from || '') >= from)
    // (v1.0.3108) ไม่มีตารางเวร: วันเดียว → บอกคนที่หยุดประจำสัปดาห์ (staff.weeklyOff) ด้วย
    const wk = !day?.week && from === to ? alive(d.staff).filter(s => s.status !== 'inactive' && s.active !== false && Array.isArray(s.weeklyOff) && s.weeklyOff.map(Number).includes(wd(from))).map(who) : []
    const leave = (off.length ? `\n🏖 ลา: ${off.slice(0, 8).map(l => l.staff).join(', ')}` : '') + (wk.length ? `\n🛌 หยุดประจำสัปดาห์: ${wk.slice(0, 10).join(', ')}` : '')
    if (!rows.length) return { n: 0, text: `🕘 ${day?.month ? (day.month === 2 ? 'เดือนหน้า' : 'ถึงสิ้นเดือนนี้') : day?.week ? (day.week === 2 ? 'สัปดาห์หน้า' : '7 วันนี้') : head(from)} ยังไม่มีตารางเวรในแอป${leave}\n💡 ถ่ายรูปตารางเวรโยนให้ AI อ่าน ระบบลงให้ทุกคน` }
    return { n: rows.length, text: ['🕘 ตารางเวร', ...byDay(rows, 'date').map(([k, l]) => { const g = {}; l.forEach(r => (g[r.shift] ||= []).push(staff.get(r.staffId))); return `${head(k)}\n${Object.keys(SHIFT_TH).filter(x => g[x]).map(x => `• ${SHIFT_TH[x]}: ${g[x].join(', ')}`).join('\n')}` })].join('\n') + leave }
  }
  if (m === 'post') {
    const all = alive(d.content_calendar).filter(r => r.status !== 'published' && /^\d{4}-/.test(String(r.publishDate || '')))
    const rows = all.filter(r => r.publishDate >= from && r.publishDate <= to), late = all.filter(r => r.publishDate < today && r.publishDate >= plus(today, -7)), next = all.filter(r => r.publishDate > to).sort((a, b) => a.publishDate < b.publishDate ? -1 : 1)[0]
    const line = r => `• ${POST_TYPES[r.type] || '📝'} ${r.title}${(r.platforms || []).length ? ` (${r.platforms.join(', ')})` : ''}${r.time ? ` ${r.time} น.` : ''}${r.author && r.author !== 'ทีมการตลาด' ? ` — ${r.author}` : ''}${r.caption ? `\n   ${String(r.caption).slice(0, 160)}` : ''}`
    const tail = [late.length ? `⚠️ เลยวันแล้วยังไม่ลง ${late.length} ชิ้น: ${late.slice(0, 3).map(r => r.title).join(' · ')}` : '', !rows.length && next ? `ชิ้นถัดไป ${dmy(next.publishDate)}: ${next.title}` : ''].filter(Boolean)
    if (!rows.length) return { n: 0, text: [`🗓️ ${day?.month ? (day.month === 2 ? 'เดือนหน้า' : 'ถึงสิ้นเดือนนี้') : day?.week ? (day.week === 2 ? 'สัปดาห์หน้า' : '7 วันนี้') : head(from)} ไม่มีโพสต์ในแผน`, ...tail, all.length ? '' : '💡 โยนรูปหรือไฟล์แผนคอนเทนต์ให้ AI อ่าน ระบบลงปฏิทินให้'].filter(Boolean).join('\n') }
    return { n: rows.length, text: [`🗓️ โพสต์ในแผน ${rows.length} ชิ้น`, ...byDay(rows, 'publishDate').map(([k, l]) => `${head(k)}\n${l.map(line).join('\n')}`), ...tail].join('\n') }
  }
  if (m === 'target') {
    const ask = arguments[0], nx = Number(today.slice(5, 7)) % 12
    const y = ask.ym ? Number(ask.ym.slice(0, 4)) : Number(today.slice(0, 4)) + (nx === 0 ? 1 : 0), mo = ask.ym ? Number(ask.ym.slice(5, 7)) - 1 : nx
    const ym = `${y}-${String(mo + 1).padStart(2, '0')}`, name = `${MON[mo]} ${y + 543}`
    const units = Number(alive(d.sales_budgets).find(b => Number(b.year) === y)?.units?.[mo]) || 0
    const per = Object.entries(alive(d.sales_targets).find(r => (r.month || r.id) === ym)?.targets || {}).filter(([, n]) => Number(n) > 0).sort((a, b) => b[1] - a[1])
    if (ask.me) { // (v1.0.3115) เป้าของคนที่ถาม — d.myNames = ชื่อเต็ม/ชื่อเล่นของผู้ใช้ (ตัดคำนำหน้า ตัวเล็ก)
      const nn = x => String(x || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/^(นางสาว|นาง|นาย|น\.ส\.|คุณ|mrs\.?|mr\.?|ms\.?|miss)\s*/i, '').trim()
      const mine = new Set((d.myNames || []).map(nn).filter(Boolean)), hit = per.find(([n]) => mine.has(nn(n)))
      if (hit) return { n: Number(hit[1]), text: `🎯 เป้าของคุณ ${name}: ${hit[1]} คัน${units ? ` (เป้าร้าน ${units} คัน)` : ''}` }
      return { n: 0, text: `🎯 ${name} ยังไม่ได้แบ่งเป้าให้คุณ${units ? ` — เป้าร้าน ${units} คัน` : per.length ? '' : ' (ยังไม่ได้ตั้งเป้าเดือนนี้)'}\n💡 ผู้จัดการแบ่งเป้ารายคนได้ที่หน้าเป้าทั้งปี / รายได้รายเซลส์` }
    }
    if (!units && !per.length) return { n: 0, text: `🎯 ยังไม่ได้ตั้งเป้า ${name}\n💡 โยนใบเป้าจากแบรนด์ให้ AI อ่าน หรือใส่ที่หน้าเป้าทั้งปี` }
    return { n: units || per.length, text: [`🎯 เป้า ${name}${units ? `: ${units} คัน` : ''}`, ...per.slice(0, 15).map(([n, v]) => `• ${n} ${v} คัน`), units && per.length && per.reduce((a, x) => a + Number(x[1]), 0) < units ? `⚠️ แบ่งให้เซลส์แล้ว ${per.reduce((a, x) => a + Number(x[1]), 0)} คัน ยังขาดอีก ${units - per.reduce((a, x) => a + Number(x[1]), 0)}` : ''].filter(Boolean).join('\n') }
  }
  if (m === 'ytarget') {
    const y = arguments[0].year === 'next' ? Number(today.slice(0, 4)) + 1 : Number(arguments[0].year) || Number(today.slice(0, 4)) + 1
    const units = (alive(d.sales_budgets).find(b => Number(b.year) === y)?.units || []).map(n => Number(n) || 0)
    const total = units.reduce((a, n) => a + n, 0)
    if (!total) return { n: 0, text: `🎯 ยังไม่ได้ตั้งเป้าทั้งปี ${y + 543}\n💡 โยนใบเป้าจากแบรนด์ให้ AI อ่าน หรือใส่เองที่หน้าเป้าทั้งปี (Sales Budget)` }
    const SH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
    const q = [0, 3, 6, 9].map(i => units.slice(i, i + 3).reduce((a, n) => a + n, 0))
    return { n: total, text: [`🎯 เป้าทั้งปี ${y + 543}: ${total} คัน (เฉลี่ยเดือนละ ${Math.round(total / 12 * 10) / 10} คัน)`, units.map((n, i) => `${SH[i]} ${n}`).join(' · '), `ไตรมาส: ${q.map((n, i) => `Q${i + 1} ${n}`).join(' · ')}`].join('\n') }
  }
  if (m === 'tenure') {
    const act = alive(d.staff).filter(x => x.status !== 'inactive' && x.active !== false && /^\d{4}-\d{2}-\d{2}/.test(String(x.startDate || '')))
    const yrs = x => { const a = String(x.startDate), y = Number(today.slice(0, 4)) - Number(a.slice(0, 4)); return today.slice(5, 10) >= a.slice(5, 10) ? y : y - 1 }
    if (arguments[0].me) {
      const x = act[0]
      if (!x || act.length !== 1) return { n: 0, text: 'ℹ️ ยังไม่พบวันเริ่มงานของคุณในหน้าพนักงาน — ให้ HR ใส่วันเริ่มงานและผูกบัญชีให้' }
      const y = yrs(x), days = Math.round((Date.parse(today) - Date.parse(String(x.startDate).slice(0, 10))) / 864e5), mo = Math.floor((days % 365.25) / 30.44)
      let nx = `${Number(today.slice(0, 4))}-${String(x.startDate).slice(5, 10)}`; if (nx <= today) nx = `${Number(today.slice(0, 4)) + 1}-${String(x.startDate).slice(5, 10)}`
      return { n: 1, text: `🏅 คุณทำงานมา ${y >= 1 ? `${y} ปี ` : ''}${mo} เดือน (เริ่ม ${dmy(x.startDate)})\nครบ ${y + 1} ปี ${dmy(nx)}${y < 1 ? ' — ครบ 1 ปีแล้วได้สิทธิ์ลาพักร้อน' : ''}` }
    }
    if (!act.length) return { n: 0, text: 'ℹ️ ยังไม่ได้ใส่วันเริ่มงานของพนักงาน (หน้าพนักงาน ✏️)' }
    if (arguments[0].rank) return { n: act.length, text: ['🏅 อายุงานพนักงาน (นานสุดก่อน)', ...act.sort((a, b) => String(a.startDate).localeCompare(String(b.startDate))).slice(0, 15).map(x => { const y = yrs(x); return `• ${who(x)} — ${y >= 1 ? `${y} ปี` : 'ยังไม่ครบปี'} (เริ่ม ${dmy(x.startDate)})` })].join('\n') }
    // ครบรอบวันเริ่มงานใน 45 วันข้างหน้า
    const end = plus(today, 45)
    const rows = act.map(x => { let y = Number(today.slice(0, 4)), at = `${y}-${String(x.startDate).slice(5, 10)}`; if (at < today) at = `${y + 1}-${String(x.startDate).slice(5, 10)}`; return { x, at, n: Number(at.slice(0, 4)) - Number(String(x.startDate).slice(0, 4)) } })
      .filter(r => r.at <= end && r.n >= 1).sort((a, b) => a.at.localeCompare(b.at))
    if (!rows.length) return { n: 0, text: '🏅 ใน 45 วันข้างหน้าไม่มีพนักงานครบรอบปีทำงาน' }
    return { n: rows.length, text: ['🏅 ครบรอบปีทำงานใน 45 วันข้างหน้า', ...rows.map(r => `• ${who(r.x)} — ครบ ${r.n} ปี ${dmy(r.at)}${r.n === 1 ? ' (เริ่มได้สิทธิ์ลาพักร้อน)' : ''}`)].join('\n') }
  }
  if (m === 'myoff') {
    const act = alive(d.staff)
    if (act.length !== 1) return { n: 0, text: 'ℹ️ ยังไม่พบข้อมูลพนักงานของคุณ — ให้ HR ผูกบัญชีกับหน้าพนักงานก่อน' }
    const x = act[0], full = [x.firstName, x.lastName].filter(Boolean).join(' ').trim()
    const wk = Array.isArray(x.weeklyOff) ? x.weeklyOff.map(Number).filter(n => n >= 0 && n <= 6).sort() : []
    const lv = alive(d.leave_requests).filter(l => l.status === 'approved' && String(l.staff || '').trim() === full && String(l.to || l.from || '') >= today).sort((a, b) => String(a.from).localeCompare(String(b.from)))
    return { n: wk.length + lv.length, text: [`🛌 วันหยุดประจำสัปดาห์: ${wk.length ? wk.map(n => 'วัน' + DAYN[n]).join(', ') : 'ยังไม่ได้ตั้ง (ให้ HR ตั้งที่หน้าพนักงาน)'}`,
      lv.length ? '🏖 ลาที่อนุมัติแล้ว: ' + lv.slice(0, 6).map(l => dmy(String(l.from)) + (l.to && l.to !== l.from ? '–' + dmy(String(l.to)) : '')).join(', ') : '🏖 ยังไม่มีวันลาที่อนุมัติข้างหน้า',
      '💡 วันหยุดร้าน/นักขัตฤกษ์ ถาม "วันหยุดเดือนหน้า"'].join('\n') }
  }
  if (m === 'bday') {
    const t = Number(today.slice(5, 7)), mon = arguments[0].next ? (t % 12) + 1 : t
    const rows = alive(d.staff).filter(x => x.status !== 'inactive' && x.active !== false && /^\d{4}-\d{2}-\d{2}/.test(String(x.birthDate || '')) && Number(String(x.birthDate).slice(5, 7)) === mon)
      .sort((a, b) => String(a.birthDate).slice(8, 10).localeCompare(String(b.birthDate).slice(8, 10)))
    const label = `${arguments[0].next ? 'เดือนหน้า' : 'เดือนนี้'} (${MON[mon - 1]})`
    const noDob = alive(d.staff).filter(x => x.status !== 'inactive' && x.active !== false && !x.birthDate).length
    const tail = noDob ? `ℹ️ ยังไม่ได้ใส่วันเกิด ${noDob} คน (หน้าพนักงาน ✏️)` : ''
    if (!rows.length) return { n: 0, text: [`🎂 ${label} ไม่มีพนักงานวันเกิด`, tail].filter(Boolean).join('\n') }
    return { n: rows.length, text: [`🎂 พนักงานวันเกิด${label} ${rows.length} คน`, ...rows.map(x => `• ${who(x)} — ${Number(String(x.birthDate).slice(8, 10))} ${MON[mon - 1]}${String(x.birthDate).slice(5, 10) === today.slice(5, 10) ? ' 🎉 วันนี้!' : ''}`), tail].filter(Boolean).join('\n') }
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
