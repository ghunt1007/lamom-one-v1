// (v1.0.2040) "สรุปวันนี้ของฉัน" / "วันนี้ฉันทำอะไรไปบ้าง" — สรุปผลงานวันนี้ของเซลส์คนที่ถาม (ฟังก์ชันล้วน ทดสอบได้)
// rows: { logs: comm_logs, quotes, drives: test_drives, notes: customer_notes, customers, followups (pending) }
export function isMyDayDoneQuestion(t = '') {
  const z = String(t).replace(/\s+/g, '').replace(/(?:ครับ|ค่ะ|คะ)$/, '')
  return /^(?:สรุป(?:งาน|ผลงาน)?วันนี้(?:ของ)?(?:ฉัน|ผม|หนู|เรา)|วันนี้(?:ฉัน|ผม|หนู|เรา)?ทำ(?:อะไร)?ไป(?:แล้ว)?(?:บ้าง|เท่าไหร่|เท่าไร|กี่อย่าง)|ผลงาน(?:ของ)?(?:ฉัน|ผม|หนู|เรา)?วันนี้|วันนี้ได้อะไรบ้าง)$/.test(z)
}

export function myDayDoneText({ logs = [], quotes = [], drives = [], notes = [], customers = [], followups = [] }, { name, today, toDate, norm, fmtDate }) {
  const me = norm(name)
  const isMe = n => { const k = norm(n); return !!k && !!me && (k === me || k.includes(me) || me.includes(k)) }
  const alive = rows => (rows || []).filter(r => r && !r.deleted)
  const onToday = v => toDate(v) === today
  const myLogs = alive(logs).filter(l => onToday(l.createdAt) && isMe(l.createdBy))
  const calls = myLogs.filter(l => l.type === 'call')
  const noAns = calls.filter(l => /ไม่รับสาย|ไม่ติด|ติดต่อไม่ได้|ปิดเครื่อง/.test(String(l.note || ''))).length
  const lineN = myLogs.filter(l => l.type === 'line').length
  const people = new Set(myLogs.map(l => l.customerId).filter(Boolean)).size
  const q = alive(quotes).filter(x => onToday(x.createdDate || x.createdAt) && isMe(x.salesperson))
  const td = alive(drives).filter(x => String(x.date || '').slice(0, 10) === today && isMe(x.staff))
  const tdDone = td.filter(x => x.result || ['completed', 'done'].includes(x.status)).length
  const nt = alive(notes).filter(x => onToday(x.time || x.createdAt) && isMe(x.staff)).length
  const mine = alive(customers).filter(c => isMe(c.assignedTo))
  const newLeads = mine.filter(c => onToday(c.createdAt))
  const untouched = newLeads.filter(c => !c.lastContactAt).length
  const pend = alive(followups).filter(f => f.status === 'pending' && isMe(f.salesperson) && f.dueDate)
  const overdue = pend.filter(f => String(f.dueDate).slice(0, 10) <= today).length
  const [y, m, d] = today.split('-').map(Number)
  const tmr = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
  const tomorrow = pend.filter(f => String(f.dueDate).slice(0, 10) === tmr).length
  const lines = [`📊 สรุปวันนี้ของ ${name} (${fmtDate(today)})`]
  lines.push(calls.length || lineN ? `📞 โทร ${calls.length} สาย${noAns ? ` (ไม่รับ ${noAns})` : ''}${lineN ? ` · 💚 ทัก LINE ${lineN}` : ''} · ลูกค้า ${people} คน` : '📞 ยังไม่มีบันทึกโทร/ทักวันนี้')
  if (q.length) lines.push(`📄 ออกใบเสนอ ${q.length} ใบ`)
  if (td.length) lines.push(`🔑 ทดลองขับ ${td.length} ราย${tdDone ? ` (บันทึกผลแล้ว ${tdDone})` : ''}`)
  if (nt) lines.push(`📝 จดโน้ต ${nt} รายการ`)
  if (newLeads.length) lines.push(`🧲 ลีดใหม่วันนี้ ${newLeads.length} ราย${untouched ? ` · ⚠️ ยังไม่ติดต่อ ${untouched}` : ''}`)
  lines.push(`📅 พรุ่งนี้มีนัดโทร ${tomorrow} ราย${overdue ? ` · ⚠️ ค้างถึงวันนี้ ${overdue} ราย (พิมพ์ "งาน")` : ''}`)
  const tip = untouched ? '💡 โทรหาลีดใหม่ก่อนเลิกงาน — ลีดที่ติดต่อในวันแรกปิดได้ง่ายกว่ามาก'
    : overdue ? '💡 ปิดนัดที่ค้าง: พิมพ์ "โทรแล้ว <ชื่อ> <ผล>" หรือ "<ชื่อ>ไม่รับสาย"'
    : !calls.length ? '💡 บันทึกผลโทรได้ในข้อความเดียว: โทรแล้ว วิภา สนใจ S07 นัดพรุ่งนี้ บ่าย 2'
    : '👍 วันนี้เยี่ยมมาก'
  lines.push(tip)
  return lines.join('\n')
}
