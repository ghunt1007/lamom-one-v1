// (v1.0.2904) 🗂 ถามงานออฟฟิศที่มาจากเอกสาร (โยนให้ AI อ่านแล้วเก็บเข้าหน้า) — LAMI + LINE ใช้ร่วมกัน
// บิลรอจ่าย · สัญญา/ใบอนุญาตใกล้หมด · ดีลองค์กร · รีวิวรอตอบ · ประชุมล่าสุด · Recall · ผลโฆษณา · ผู้สมัครงาน
// ฟังก์ชันล้วน ทดสอบได้ · gate = เรื่องที่เฉพาะผู้จัดการ/ฝ่ายนั้นดูได้
import { chequesWaiting } from './chequeIn.js'
import { contractDecide } from './contractDates.js'
import { payables, dueText, hasBill, partsBills } from './payables.js'
import { formatDate, ymdBangkok } from './format.js'
import { freelanceBoard, isPendingJoin, openClaims, withBookings } from './freelance.js'
import { onlineSummary, onlineMembers, waitingFirstContact, waitText } from './onlineTeam.js'

const thb = n => `${Math.round(Number(n) || 0).toLocaleString('en-US')} บาท`
const alive = rows => (rows || []).filter(r => r && !r.deleted)
const day = v => ymdBangkok(v)
const plus = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10)
const left = (d, today) => Math.round((Date.parse(d) - Date.parse(today)) / 86400000)
const inDays = n => n < 0 ? `เลยมา ${-n} วัน` : n === 0 ? 'วันนี้' : `อีก ${n} วัน`
const more = (list, n) => list.length > n ? [`…และอีก ${list.length - n} รายการ`] : []

export const OFFICE_TOPICS = {
  // (v1.0.3412) ฟรีแลนซ์เดือนนี้: พาลูกค้ามากี่คน ส่งมอบกี่คัน ค้างจ่ายใคร
  freelance: {
    re: /(?:ฟรีแลนซ์|freelance|ตัวแทน(?:ขาย|หาลูกค้า))\s*(?:คน)?\s*(?:ไหน|ใคร|กี่คน|เดือนนี้|ค้าง|ค่าตอบแทน|ยอด|ผลงาน|พา|หาลูกค้า|ขายได้|ทั้งหมด|มี|บ้าง|ไหม|รอ|อนุมัติ|$)|(?:ค่าตอบแทน|ค้างจ่าย|ยอด|ผลงาน|จ่าย|สมัคร).*(?:ฟรีแลนซ์|ตัวแทนขาย)/i,
    not: /ลูกค้า\s*(?:ที่)?\s*(?:เป็น|อาชีพ|ทำ)|เป็นฟรีแลนซ์|อาชีพ|เอกสาร|ออกรถ|รายได้|ผ่อน|กู้|ไฟแนนซ์|ธนาคาร|เตรียม|อยู่(?:ตรง|ที่)?ไหน|เมนู/,
    cols: ['referrers', 'customers', 'bookings'], page: '/crm/freelance', label: '🧑‍💼 เปิดหน้าฟรีแลนซ์',
    answer({ referrers, customers: raw, bookings }, { today }) {
      const customers = withBookings(raw, bookings || []) // (v1.0.3423) ใบจองจริงยืนยันขั้น
      const b = freelanceBoard(referrers, customers, String(today).slice(0, 7))
      // (v1.0.3420) ใบสมัครรออนุมัติ + ลูกค้าเดิมที่ส่งชื่อมา รอตัดสิน
      const pend = (referrers || []).filter(isPendingJoin), cl = openClaims(customers)
      const wait = [pend.length ? `📝 สมัครเข้ามารออนุมัติ ${pend.length} คน: ${pend.slice(0, 5).map(f => f.name || '-').join(', ')}` : '', cl.length ? `🤔 ส่งชื่อลูกค้าเดิมมา รอตัดสินว่าจะนับให้ไหม ${cl.length} คน` : ''].filter(Boolean)
      if (!b.rows.length) return wait.length ? wait.join('\n') :  '🧑‍💼 ยังไม่มีฟรีแลนซ์ในระบบ — เพิ่มที่หน้า ฟรีแลนซ์ ระบบให้ลิงก์และ QR ส่งต่อได้ทันที'
      return [`🧑‍💼 ฟรีแลนซ์ ${b.active} คน · เดือนนี้ลูกค้าเข้า ${b.leadsMonth} คน · ส่งมอบ ${b.soldMonth} คัน${b.owed ? ` · ค้างจ่าย ${thb(b.owed)}` : ''}`,
        ...b.rows.filter(r => r.st.leads || r.st.owed).slice(0, 8).map(({ fl, st }) => `• ${fl.name || fl.code}: ลูกค้า ${st.leads} (คุยอยู่ ${st.open}) · จอง ${st.booked} · ส่งมอบ ${st.sold}${st.owed ? ` · ค้าง ${thb(st.owed)}` : ''}${st.noRate ? ' · ⚠️ ยังไม่ตั้งค่าตอบแทน' : ''}`),
        ...(b.rows.every(r => !r.st.leads) ? ['ยังไม่มีลูกค้าเข้ามาจากลิงก์ของฟรีแลนซ์'] : []), ...wait].join('\n')
    },
  },
  // (v1.0.3412) ทีมขายออนไลน์: ลีดเดือนนี้ ยังไม่มีคนดูแล รอโทรครั้งแรก ผลงานรายคน
  online: {
    re: /ทีม\s*(?:ขาย)?\s*ออนไลน์|แอดมินเพจ|ลีด\s*ออนไลน์/i,
    not: /เทียบ|vs|อยู่(?:ตรง|ที่)?ไหน|เมนู/i,
    cols: ['customers', 'master_data'], page: '/crm/online-team', label: '💻 เปิดหน้าทีมขายออนไลน์',
    answer({ customers, master_data }, { today, now = Date.now() }) {
      const map = (master_data || [])[0]?.salesStaffChannel || {}
      const team = onlineMembers(Object.keys(map), n => map[n])
      const s = onlineSummary(customers, team, String(today).slice(0, 7), now)
      const wait = waitingFirstContact(customers, team, now)
      return [`💻 ลีดออนไลน์เดือนนี้ ${s.leads} ราย · จอง ${s.booked} · ส่งมอบ ${s.sold}`,
        s.unassigned ? `📥 ยังไม่มีคนดูแล ${s.unassigned} ราย` : '📥 ทุกลีดมีคนดูแลแล้ว',
        ...(wait.length ? [`⏰ ยังไม่ได้โทรครั้งแรก ${wait.length} ราย: ${wait.slice(0, 5).map(w => `${w.c.firstName || 'ลูกค้า'} (${w.c.assignedTo} รอ ${waitText(w.mins)})`).join(', ')}`] : []),
        ...(team.length ? s.members.filter(m => m.leads).map(m => `• ${m.name}: ลีด ${m.leads} · โทรใน 1 ชม. ${m.fast} · จอง ${m.booked}${m.none ? ` · ยังไม่โทร ${m.none}` : ''}`) : ['ยังไม่ได้เลือกสมาชิกทีมออนไลน์ (ตั้งที่หน้า ทีมขายออนไลน์)'])].join('\n')
    },
  },
  // (v1.0.3407) เช็คที่รับไว้รอเข้าบัญชี และเช็คที่ออกให้ผู้ขายแล้วเงินยังไม่ออก
  cheques: {
    re: /เช็[คก].*(?:เข้าบัญชี|ยังไม่เข้า|รอเข้า|ล่วงหน้า|ออกให้|จะออก|ใบไหน|กี่ใบ|รับไว้|รับมา)|(?:มี|ดู)เช็[คก](?:ไหม|ค้าง|รอ)/, not: /ระยะ|สต็?[อ๊]*ก|เช็[คก](?:ยอด|ว่า|ดู|ให้)/, cols: ['cashier_payments', 'purchase_orders', 'parts_orders'], gate: 'finance', page: '/finance/cashier', label: '💵 เปิดจุดรับเงิน',
    answer({ cashier_payments, purchase_orders, parts_orders = [] }, { today }) {
      const got = chequesWaiting(cashier_payments, today), out = [...alive(purchase_orders), ...partsBills(parts_orders)].filter(p => p.paidCheque && p.paidDate > today).map(p => ({ ...p, net: (Number(p.billAmount) || 0) - (Number(p.paidCut) || 0) })).sort((a, b) => a.paidDate.localeCompare(b.paidDate))
      if (!got.length && !out.length) return '🧾 ไม่มีเช็คที่รอเข้าหรือรอออก'
      return [...(got.length ? [`🧾 เช็คที่รับไว้รอเข้าบัญชี ${got.length} ใบ รวม ${thb(got.reduce((a, c) => a + (Number(c.p.amount) || 0), 0))}`, ...got.slice(0, 8).map(c => `• ${c.p.customer || '-'} ${thb(c.p.amount)} เลขที่ ${c.p.cheque.no} ${c.ready ? `นำเข้าได้ตั้งแต่ ${formatDate(c.date)}${c.late ? ' ควรถามธนาคาร' : ''}` : `ลงวันที่ ${formatDate(c.date)}`}`), ...more(got, 8)] : []),
        ...(out.length ? [`💸 เช็คที่ออกไปแล้ว เงินยังไม่ออก ${out.length} ใบ รวม ${thb(out.reduce((a, p) => a + p.net, 0))}`, ...out.slice(0, 8).map(p => `• ${p.supplier || '-'} ${thb(p.net)} เงินจะออก ${formatDate(p.paidDate)}`), ...more(out, 8)] : [])].join('\n')
    },
  },
  bills: {
    re: /(?:บิล|ใบแจ้งหนี้|ใบวางบิล|เจ้าหนี้|ซัพพลายเออร์).*(?:จ่าย|ค้าง|ครบกำหนด|อะไรบ้าง|กี่ใบ|เท่าไ)|(?:ต้อง|รอ|ค้าง)จ่าย(?:บิล|ค่าอะไร|ใคร|เจ้าไหน)|(?:po|พีโอ|ใบสั่งซื้อ)\s*(?:ที่)?(?:รอ|ค้าง)/i,
    not: /ลูกค้า|ลูกหนี้|ค่าคอม|ไฟแนนซ์|รอเก็บ|ใบแจ้งหนี้.*(?:ยังไม่|ค้าง|เกินกำหนด|เลยกำหนด)/, cols: ['purchase_orders', 'parts_orders'], gate: 'finance', page: '/finance/po', label: '🧮 เปิดหน้าใบสั่งซื้อ',
    answer({ purchase_orders, parts_orders = [] }, { today, q }) {
      const pay = payables([...purchase_orders, ...partsBills(parts_orders)], today), wk = /อาทิตย์|สัปดาห์|7 ?วัน/.test(q), owe = pay.rows.filter(r => !wk || r.days <= 7), bl = owe.length ? [`💸 บิลผู้ขายที่ต้องจ่าย ${owe.length} ใบ รวม ${thb(owe.reduce((a, r) => a + r.amt, 0))}`, ...owe.slice(0, 10).map(r => `• ${r.who} ${thb(r.amt)} · ${formatDate(r.due)} (${dueText(r.days)})`), ...more(owe, 10)] : []
      if (pay.noBill.length) bl.push(`🧾 รับของแล้วยังไม่ลงบิล ${pay.noBill.length} ใบ`)
      const wait = alive(purchase_orders).filter(p => !hasBill(p) && ['pending', 'approved', 'ordered'].includes(p.status) && !p.paidDate).map(p => ({ ...p, due: day(p.expectedDate) }))
      const week = /อาทิตย์|สัปดาห์|7 ?วัน/.test(q), list = wait.filter(p => !week || (p.due && p.due <= plus(today, 7))).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
      if (!list.length && bl.length) return bl.join('\n')
      if (!list.length) return `🧮 ไม่มีบิล/ใบสั่งซื้อที่รออยู่${week ? 'ใน 7 วันนี้' : ''} 👍`
      return [...(bl.length ? [...bl, ''] : []), `🧮 บิล/ใบสั่งซื้อที่ยังไม่ปิด ${list.length} รายการ · รวม ${thb(list.reduce((s, p) => s + (Number(p.amount) || 0), 0))}`,
        ...list.slice(0, 10).map(p => `• ${p.supplier || '-'} ${thb(p.amount)}${p.due ? ` · ${formatDate(p.due)} (${inDays(left(p.due, today))})` : ''}${p.status === 'pending' ? ' · รออนุมัติ' : ''}${p.isQuote ? ' · ใบเสนอราคา' : ''}`), ...more(list, 10)].join('\n')
    },
  },
  contracts: {
    re: /สัญญา.*(?:หมด|ใกล้|ต่อ|มีอะไรบ้าง)|(?:ใบอนุญาต|ไลเซนส์).*(?:หมด|ใกล้|ต่อ|มีอะไรบ้าง)/,
    not: /ลูกค้า|จอง|เช่าซื้อ|ไฟแนนซ์|รับประกัน|ประกันรถ|ซื้อขาย/, cols: ['contracts', 'licenses'], gate: 'manager', page: '/documents/contracts', label: '📜 เปิดหน้าสัญญา',
    answer({ contracts, licenses }, { today, q }) {
      const lic = /ใบอนุญาต|ไลเซนส์/.test(q) && !/สัญญา/.test(q)
      const rows = [...(lic ? [] : alive(contracts).filter(c => c.endDate && !['terminated', 'cancelled', 'ended'].includes(c.status)).map(c => ({ icon: '📜', name: `${c.title || 'สัญญา'}${c.party ? ` (${c.party})` : ''}${Number(c.noticeDays) > 0 ? ' วันสุดท้ายที่แจ้งไม่ต่อ' : ''}`, end: contractDecide(c, today) }))),
        ...alive(licenses).filter(l => l.expiry).map(l => ({ icon: '🎫', name: l.name, end: day(l.expiry) }))].filter(x => x.end >= plus(today, -60)).sort((a, b) => a.end.localeCompare(b.end))
      const near = rows.filter(x => x.end <= plus(today, 90))
      const what = lic ? 'ใบอนุญาต' : 'สัญญา/ใบอนุญาต'
      if (!rows.length) return `📜 ยังไม่มี${what}ที่บันทึกวันหมดอายุไว้\n💡 โยนรูปหรือ PDF ให้ AI อ่าน ระบบลงวันหมดอายุและเตือนให้`
      if (!near.length) return `✅ ไม่มี${what}ที่หมดใน 90 วันนี้ · ใบที่หมดก่อนสุดคือ ${rows[0].name} ${formatDate(rows[0].end)}`
      return [`⏰ ${what}ที่หมดแล้วหรือจะหมดใน 90 วัน ${near.length} รายการ`, ...near.slice(0, 10).map(x => `${x.icon} ${x.name} — ${formatDate(x.end)} (${inDays(left(x.end, today))})`), ...more(near, 10)].join('\n')
    },
  },
  fleet: {
    re: /(?:ดีล|ลูกค้า|ใบเสนอ(?:ราคา)?)\s*(?:องค์กร|ฟลีต|ฟลีท|fleet|บริษัท|ราชการ)|งาน(?:ประมูล|ราชการ)|(?:ฟลีต|ฟลีท|fleet|ประมูล).*(?:กี่|อะไรบ้าง|ไหม|มีไหม|ค้าง|ถึงไหน)/i,
    not: /ออกใบ|สร้าง|เพิ่ม/, cols: ['fleet_deals', 'gov_bids', 'corporate_quotes'], page: '/crm/fleet', label: '🏢 เปิดดีลองค์กร',
    answer({ fleet_deals, gov_bids, corporate_quotes }, { today }) {
      const ST = { prospect: 'ยังไม่ส่งใบเสนอ', proposal: 'ส่งใบเสนอแล้ว', negotiation: 'กำลังเจรจา' }
      const deals = alive(fleet_deals).filter(d => ST[d.status]), bids = alive(gov_bids).filter(b => !['won', 'lost', 'cancelled'].includes(b.status) && (!b.deadline || day(b.deadline) >= today))
      const cq = alive(corporate_quotes).filter(x => ['sent', 'reviewed'].includes(x.status) && x.validUntil && day(x.validUntil) <= plus(today, 7) && day(x.validUntil) >= today)
      if (!deals.length && !bids.length) return '🏢 ไม่มีดีลองค์กรหรืองานประมูลที่เปิดอยู่\n💡 โยนอีเมล/หนังสือขอราคาให้ AI อ่าน ระบบเปิดดีลและเตรียมใบเสนอให้'
      const units = deals.reduce((s, d) => s + (Number(d.units) || 0), 0)
      return [...(deals.length ? [`🏢 ดีลองค์กรที่เปิดอยู่ ${deals.length} ราย · ${units} คัน`, ...deals.slice(0, 8).map(d => `• ${d.company || '-'} — ${d.model || 'รถ'} ${d.units || 1} คัน · ${ST[d.status]}`), ...more(deals, 8)] : []),
        ...(bids.length ? [`🏛️ งานประมูลที่ยังยื่นได้ ${bids.length} งาน`, ...bids.sort((a, b) => day(a.deadline).localeCompare(day(b.deadline))).slice(0, 5).map(b => `• ${b.agency || b.project || 'งานประมูล'} — ${b.deadline ? `ปิดรับ ${formatDate(day(b.deadline))} (${inDays(left(day(b.deadline), today))})` : 'ยังไม่ใส่วันปิดรับ'}`)] : []),
        ...(cq.length ? [`⏳ ใบเสนอที่ใกล้หมดอายุ: ${cq.slice(0, 5).map(x => `${x.company} (${formatDate(x.validUntil)})`).join(', ')}`] : [])].join('\n')
    },
  },
  reviews: {
    re: /รีวิว.*(?:ตอบ|ใหม่|ค้าง|อะไรบ้าง|กี่|ดาว|ล่าสุด)|^(?:มี)?รีวิว(?:ลูกค้า|ไหม)?$/, cols: ['marketing_reviews', 'customer_reviews'], page: '/marketing/reviews', label: '🌟 เปิดหน้ารีวิว',
    answer({ marketing_reviews, customer_reviews }) {
      const all = [...alive(marketing_reviews), ...alive(customer_reviews).map(r => ({ author: r.customer, rating: Number(r.score) || 0, text: r.comment, reply: r.replyText, status: r.replied ? 'replied' : 'pending' }))], wait = all.filter(r => !r.reply && r.status !== 'replied').sort((a, b) => (a.rating || 5) - (b.rating || 5))
      if (!all.length) return '🌟 ยังไม่มีรีวิวในแอป\n💡 แคปหน้าจอรีวิวแล้วโยนให้ AI อ่าน ได้ข้อความตอบพร้อมก๊อปเลย'
      const scored = all.filter(r => Number(r.rating) > 0), avg = scored.length ? scored.reduce((s, r) => s + Number(r.rating), 0) / scored.length : 0
      return [`🌟 รีวิวรอตอบ ${wait.length} จาก ${all.length} รีวิว · เฉลี่ย ${avg.toFixed(1)} ดาว`, ...wait.slice(0, 5).map(r => `• ${r.rating || '-'}⭐ ${r.author || 'ลูกค้า'}: "${String(r.text || '').slice(0, 80)}"${r.draftReply ? '\n   ↳ มีร่างข้อความตอบแล้ว' : ''}`), ...more(wait, 5)].join('\n')
    },
  },
  meeting: {
    re: /(?:สรุป|มติ|บันทึก|ผล)\s*(?:การ)?ประชุม(?:ล่าสุด|ครั้งที่แล้ว|เมื่อวาน|ที่แล้ว|.*(?:ว่าไง|อะไรบ้าง))|ประชุม(?:ล่าสุด|ครั้งที่แล้ว)/, cols: ['meeting_minutes'], page: '/comms/meetings', label: '🗒️ เปิดบันทึกประชุม',
    answer({ meeting_minutes }) {
      const m = alive(meeting_minutes).filter(x => x.minutes || x.actions?.length || x.agenda?.length).sort((a, b) => day(b.date).localeCompare(day(a.date)))[0]
      if (!m) return '🗒️ ยังไม่มีบันทึกประชุมในแอป\n💡 ถ่ายกระดานหรือโยนไฟล์บันทึกให้ AI อ่าน งานของแต่ละคนขึ้นปฏิทินให้เอง'
      return [`🗒️ ${m.title || 'ประชุมทีม'} · ${formatDate(day(m.date))}`, m.minutes && String(m.minutes).slice(0, 600), ...(m.actions || []).slice(0, 10).map(a => `${a.done ? '✅' : '▫️'} ${a.task || a.text || a.what || ''}${a.owner && a.owner !== '-' ? ` — ${a.owner}` : ''}${a.due ? ` (${formatDate(a.due)})` : ''}`)].filter(Boolean).join('\n')
    },
  },
  recall: {
    re: /recall|รีคอล|เรียกคืน/i, not: /แจ้งลูกค้า|เพิ่ม|สร้าง/, cols: ['recall_campaigns', 'recall_campaign_vehicles'], page: '/service/recall', label: '📣 เปิดหน้า Recall',
    answer({ recall_campaigns, recall_campaign_vehicles }) {
      const open = alive(recall_campaigns).filter(r => !['closed', 'completed', 'done'].includes(r.status)), cars = alive(recall_campaign_vehicles)
      if (!open.length) return '✅ ไม่มีประกาศเรียกคืนรถที่เปิดอยู่'
      return [`📣 ประกาศเรียกคืนที่เปิดอยู่ ${open.length} เรื่อง`, ...open.slice(0, 5).map(r => {
        const mine = cars.filter(v => v.recallId === r.id), wait = mine.filter(v => v.vStatus === 'pending_contact')
        return `• ${r.title || 'ประกาศ'} (${r.model || '-'})${r.deadline ? ` ภายใน ${formatDate(day(r.deadline))}` : ''} — รถลูกค้าเรา ${mine.length} คัน${wait.length ? ` ยังไม่ได้แจ้ง ${wait.length}: ${wait.slice(0, 5).map(v => v.owner).join(', ')}` : ''}`
      })].join('\n')
    },
  },
  ads: {
    re: /(?:ผล|ค่า|ยอด|งบ)\s*(?:โฆษณา|แอด|ads?\b)|(?:โฆษณา|แอด(?!มิน)|(?<![a-z])ads?\b).*(?:ลีด|ถูกสุด|แพงสุด|เป็นไง|ใช้ไปเท่าไ|คุ้ม)/i, not: /เขียน|ทำโฆษณา|สร้าง/, cols: ['marketing_campaigns', 'lead_gen_campaigns'], gate: 'manager', page: '/marketing/campaigns', label: '📊 เปิดหน้าแคมเปญการตลาด',
    answer({ marketing_campaigns, lead_gen_campaigns }, { today }) {
      const run = [...alive(marketing_campaigns), ...alive(lead_gen_campaigns)].filter(c => Number(c.spent) > 0 && (c.status === 'active' || day(c.endDate) >= plus(today, -30) || day(c.startDate) >= plus(today, -30)))
      if (!run.length) return '📊 ยังไม่มีผลโฆษณาช่วง 30 วันนี้ในแอป\n💡 แคปหน้า Ads Manager โยนให้ AI อ่าน ระบบเก็บยอดใช้และลีดให้'
      const sp = run.reduce((s, c) => s + Number(c.spent), 0), ld = run.reduce((s, c) => s + (Number(c.leads) || 0), 0), cpl = c => c.leads > 0 ? c.spent / c.leads : Infinity
      return [`📊 โฆษณาช่วงนี้ ${run.length} แคมเปญ · ใช้ไป ${thb(sp)}${ld ? ` · ลีด ${ld.toLocaleString('en-US')} ตามที่แพลตฟอร์มรายงาน · เฉลี่ยลีดละ ${thb(run.filter(c => Number(c.leads) > 0).reduce((s, c) => s + Number(c.spent), 0) / ld)}` : ''}`,
        ...[...run].sort((a, b) => cpl(a) - cpl(b)).slice(0, 8).map(c => `• ${c.name} — ${thb(c.spent)}${c.leads > 0 ? ` · ลีด ${c.leads} · ลีดละ ${thb(cpl(c))}` : ''}`), ...more(run, 8)].join('\n')
    },
  },
  events: {
    re: /(?:บูธ|อีเวนต์|อีเว้นท์|มอเตอร์โชว์).*(?:ที่ไหน|เมื่อไหร่|เมื่อไร|เดือนหน้า|เดือนนี้|เร็วๆ ?นี้|อะไรบ้าง|กี่งาน|ปีใหม่)/, // (v1.0.3113) +กี่งาน/เดือนนี้
    not: /ลีด|lead|ยอด|ผล|จอง|คุ้ม|ใคร|กี่(?!งาน)|ครั้งหน้า|พรุ่งนี้|วันนี้|ที่แล้ว|ที่ผ่านมา/i, cols: ['marketing_events'], page: '/marketing/events', label: '🎪 เปิดหน้างาน/อีเวนต์',
    answer({ marketing_events }, { today }) {
      const up = alive(marketing_events).filter(e => (day(e.endDate) || day(e.startDate)) >= today && e.status !== 'cancelled').sort((a, b) => day(a.startDate).localeCompare(day(b.startDate)))
      if (!up.length) return '🎪 ยังไม่มีงานออกบูธ/อีเวนต์ที่กำลังจะถึง\n💡 โยนใบเช่าพื้นที่หรือแผนงานให้ AI อ่าน ระบบลงตารางให้'
      return [`🎪 งานที่กำลังจะถึง ${up.length} งาน`, ...up.slice(0, 8).map(e => `• ${e.title || 'งาน'} — ${formatDate(day(e.startDate))}${e.endDate && day(e.endDate) !== day(e.startDate) ? ` – ${formatDate(day(e.endDate))}` : ''} (${day(e.startDate) <= today ? 'กำลังจัดอยู่' : inDays(left(day(e.startDate), today))})${e.venue ? ` · ${e.venue}` : ''}${Array.isArray(e.staff) && e.staff.length ? ` · ทีม ${e.staff.map(s => s?.name || s).join(', ')}` : ''}`), ...more(up, 8)].join('\n')
    },
  },
  applicants: {
    re: /ผู้สมัครงาน|ใบสมัครงาน|ใครสมัครงาน|คนสมัครงาน|เรซูเม่/, cols: ['recruitment_applicants'], gate: 'hr', page: '/hr/recruitment?tab=applicants', label: '🙋 เปิดใบสมัคร',
    answer({ recruitment_applicants }) {
      const open = alive(recruitment_applicants).filter(a => !['hired', 'rejected', 'withdrew'].includes(a.status)).sort((a, b) => day(b.appliedDate).localeCompare(day(a.appliedDate)))
      if (!open.length) return '🙋 ไม่มีใบสมัครงานที่รอพิจารณา'
      return [`🙋 ผู้สมัครงานที่รอพิจารณา ${open.length} คน`, ...open.slice(0, 8).map(a => `• ${a.name || '-'}${a.phone ? ` ${a.phone}` : ''}${a.appliedDate ? ` · ${formatDate(day(a.appliedDate))}` : ''}${a.interviewDate ? ` · 📅 สัมภาษณ์ ${formatDate(a.interviewDate)} ${a.interviewTime || ''}` : ''}${a.note ? ` · ${String(a.note).slice(0, 60)}` : ''}`), ...more(open, 8)].join('\n')
    },
  },
}

/** ข้อความ → เรื่องที่ถาม ('' = ไม่ใช่) */
export function officeAsk(q) {
  const t = String(q || '').trim()
  if (!t || t.length > 70 || /\n/.test(t)) return ''
  return Object.keys(OFFICE_TOPICS).find(k => OFFICE_TOPICS[k].re.test(t) && !OFFICE_TOPICS[k].not?.test(t)) || ''
}
/** สิทธิ์ดู (role ในแอป) */
export function officeAllowed(topic, role = '', grants = []) {
  const need = OFFICE_TOPICS[topic]?.gate
  return !need || ['owner', 'admin', 'manager'].includes(role) || role === need || (grants || []).includes(need)
}
export const officeDeny = topic => `🔒 เรื่องนี้ดูได้เฉพาะ${{ finance: 'ฝ่ายการเงิน', hr: ' HR ', manager: '' }[OFFICE_TOPICS[topic].gate]}${OFFICE_TOPICS[topic].gate === 'manager' ? '' : 'หรือ'}ผู้จัดการ`.replace(/\s+/g, ' ')
export const officeAnswer = (topic, data, ctx) => OFFICE_TOPICS[topic].answer(data, ctx)
