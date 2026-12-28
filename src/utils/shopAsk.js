// (v1.0.3272) LAMI: ตั้งค่าร้านตรงไหน · ราคาล้างรถ · จุดคุ้มทุน · สัดส่วนรถไฟฟ้า · ระดับและแต้มสมาชิก — ส่วนอ่านคำถามและแต่งคำตอบ (ฟังก์ชันล้วน)
import { breakEven } from './breakEven.js'
import { FUEL_GROUPS } from './fuelMix.js'

const baht = n => '฿' + Math.round(Number(n) || 0).toLocaleString('en-US')
const has = v => v != null && v !== ''

// ค่าที่ร้านต้องตั้งเอง → หน้าที่ตั้ง + ปุ่มที่ต้องกด
export const SETTINGS = [
  { re: /เป้า.{0,6}(?:kpi|ตัวชี้วัด)|(?:kpi|ตัวชี้วัด)/i, key: 'kpi', path: '/analytics/kpi', label: 'ตัวชี้วัดของร้าน', btn: '⚙ ตั้งเป้า', what: 'เป้าตัวชี้วัดของร้าน', note: 'ใส่เฉพาะข้อที่อยากตาม' },
  { re: /ล้างรถ|ดีเทล|เคลือบ|แว็กซ์/, key: 'wash', path: '/service/wash', label: 'คิวล้างรถและดีเทลลิ่ง', btn: '⚙ ราคาบริการ', what: 'ราคาล้างรถ' },
  { re: /ดอกเบี้ย.*(?:สต็อก|ฟลอร์|floor)|(?:floor|ฟลอร์|สินเชื่อสต็อก|วงเงิน).*(?:ดอกเบี้ย|วงเงิน|plan|แพลน)|วงเงินสต็อก/i, key: 'floor', path: '/dms/floorplan', label: 'สินเชื่อสต็อก', btn: '⚙️ ตั้งวงเงิน/ดอกเบี้ย', what: 'ดอกเบี้ยและวงเงินรถค้างสต็อก' },
  { re: /เวลา(?:ทำงาน|เข้างาน|เข้า-?ออก|กะ)|มาสาย|กี่นาที.*สาย/, key: 'hours', path: '/hr/attendance', label: 'ลงเวลา', btn: '⏰ เวลาทำงาน', what: 'เวลาทำงานของร้านและเกณฑ์มาสาย' },
  { re: /เงินสดย่อย/, key: 'petty', path: '/finance/petty-cash', label: 'เงินสดย่อย', btn: '⚙ ตั้งวงเงิน', what: 'วงเงินเงินสดย่อย' },
  { re: /ค่าแรง/, key: 'labor', path: '/service/estimate', label: 'ประเมินค่าซ่อม', btn: '⚙ ค่าแรง/ชม.', what: 'ค่าแรงช่างต่อชั่วโมง' },
  { re: /ค่าไฟ|ค่าชาร์จ|ราคาชาร์จ/, key: 'charging', path: '/finance/charging-revenue', label: 'ค่าชาร์จรถ', btn: '⚙ ตั้งค่าไฟ', what: 'ค่าไฟชาร์จรถ' },
  { re: /ค่า(?:จด)?ทะเบียน|ค่าจด/, key: 'regfee', path: '/crm/quotation', label: 'ใบเสนอราคา', btn: '⚙ ค่าจดทะเบียน', what: 'ค่าจดทะเบียนในใบเสนอราคา', note: 'ระหว่างนี้ใส่ให้ 2,900' },
  { re: /แนะนำเพื่อน|รางวัล.*แนะนำ|แนะนำ.*รางวัล/, key: 'referral', path: '/crm/referral', label: 'แนะนำเพื่อน', btn: '⚙ ตั้งระดับรางวัล', what: 'ระดับรางวัลแนะนำเพื่อน', at: 'ในการ์ด "ระดับรางวัล"' },
  { re: /แต้ม|สมาชิก|ของรางวัล/, key: 'club', path: '/crm/loyalty', label: 'สมาชิกลูกค้า', btn: '⚙ ตั้งกติกา', what: 'กติกาแต้มและระดับสมาชิก' },
  { re: /อัตราแลก|ค่าเงิน|สกุลเงิน/, key: 'fx', path: '/finance/multi-currency', label: 'ราคารถหลายสกุลเงิน', btn: '✏️ แก้ไขอัตราแลกเปลี่ยน', what: 'อัตราแลกเปลี่ยน' },
  { re: /(?:ปี|ระยะ|เงื่อนไข|อายุ).{0,4}(?:รับ)?ประกัน(?:รถ|ศูนย์|ตัวรถ|แบต)|รับประกัน/, key: 'warranty', path: '/service/warranty', label: 'การรับประกัน', btn: '⚙️ เงื่อนไขต่อยี่ห้อ', what: 'ปีรับประกันแต่ละยี่ห้อ' },
]

export function shopAsk(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').replace(/\s*(?:ครับ|ค่ะ|คะ|คับ)$/, '').trim()
  if (s.length < 4 || s.length > 60) return null
  if (/(?:ยังไม่(?:ได้)?|ต้อง|เหลือ.{0,4}ที่ต้อง)\s*ตั้ง(?:ค่า)?\s*(?:อะไร|ค่าอะไร|อันไหน)|^(?:ร้าน)?\s*(?:มี)?\s*(?:อะไร|ค่า(?:อะไร|ไหน)).{0,6}ยังไม่(?:ได้)?ตั้ง|^ตั้งค่า(?:ร้าน)?ครบ(?:หรือ)?(?:ยัง|ไหม)/.test(s)) return { kind: 'setup' }
  if (/^(?:จะ|อยาก|ขอ)?\s*(?:ตั้ง|แก้|เปลี่ยน|กำหนด|ใส่).*(?:ตรงไหน|ที่ไหน|หน้าไหน|เมนูไหน|ยังไง|อย่างไร)$/.test(s)) {
    const hit = SETTINGS.find(x => x.re.test(s))
    if (hit) return { kind: 'setting', hit }
  }
  // (v1.0.3299) ลูกค้าเก่าที่ควรดูแล · ผลงานช่าง · รถกลับมาซ่อมซ้ำ
  if (/^ลูกค้า(?:เก่า)?.*(?:เสี่ยง(?:จะ)?หาย|(?:กำลัง|จะ)หาย|ควร(?:ดูแล|ติดต่อ|โทรหา)ก่อน)|^ลูกค้าเก่า.*ควร(?:ดูแล|ติดต่อ|โทร)/.test(s)) return { kind: 'care' }
  if (/^ลูกค้า(?:เก่า)?.*(?:ไม่(?:ได้)?เข้าศูนย์|ไม่(?:ได้)?กลับมา(?:เข้าศูนย์)?)\s*(?:มา)?(?:นาน|เกิน\s*(?:1\s*ปี|ปี))/.test(s)) return { kind: 'care', only: 'away' }
  if (/^(?:ดู|ขอ)?\s*(?:ผลงาน|kpi)\s*(?:ของ)?ช่าง|^ช่าง.*ผลงาน|^ช่าง(?:คน)?ไหน.*(?:เงิน|รายได้|ค่าแรง).*(?:เยอะ|มาก|สูง)/i.test(s)) return { kind: 'tech', prev: /เดือน(?:ก่อน|ที่แล้ว)/.test(s) }
  if (/(?:รถ|งาน)?.{0,6}(?:ซ่อมซ้ำ|กลับมาซ่อม(?:ซ้ำ|อีก|ใหม่)|come-?back)/i.test(s) && !/ลูกค้า.*(?:โทร|นัด)/.test(s)) return { kind: 'tech', back: true, prev: /เดือน(?:ก่อน|ที่แล้ว)/.test(s) }
  if (/(?:ลดราคา|ปรับราคา|จัดโปร|ทำโปร)\s*(?:รถ)?\s*(?:รุ่น|คัน)(?:ไหน|อะไร)/.test(s)) return { kind: 'pace', slow: true, q: s }
  if (/พอขาย.*กี่(?:เดือน|วัน|สัปดาห์|อาทิตย์)|(?:สต็อก|รถ).*ขายได้อีกกี่เดือน/.test(s)) return { kind: 'pace', q: s }
  if (/^(?:ของ)?รางวัล\s*(?:คน|ลูกค้า|การ)?\s*แนะนำ(?:เพื่อน|ลูกค้า)?.{0,6}(?:เท่าไหร่|เท่าไร|กี่บาท|อะไร(?:บ้าง)?)$|^แนะนำ(?:เพื่อน|ลูกค้า)\s*(?:แล้ว)?ได้(?:รางวัล|เงิน)?\s*(?:อะไร|เท่าไหร่|เท่าไร|กี่บาท)/.test(s)) return { kind: 'referral' }
  if (/^(?:ราคา|ค่า)?\s*(?:ล้างรถ|เคลือบ(?:แก้ว|เซรามิก)?|ดีเทลลิ่ง|ซักเบาะ)\s*(?:คันละ|ราคา)?\s*(?:เท่าไหร่|เท่าไร|กี่บาท)$/.test(s)) return { kind: 'wash' }
  if (/จุดคุ้มทุน|คุ้มทุน.*กี่คัน|(?:ต้อง)?ขายกี่คัน.*(?:คุ้มทุน|ไม่ขาดทุน)|กี่คัน.*ถึง(?:จะ)?(?:ไม่ขาดทุน|คุ้ม)/.test(s) && !/รถไฟฟ้า|น้ำมัน|ลูกค้า|ชาร์จ/.test(s)) return { kind: 'breakeven' }
  if (/(?:ขาย)?\s*(?:รถ\s*)?(?:ไฟฟ้า|ev)\s*(?:ไป)?\s*(?:กี่\s*(?:เปอร์เซ็นต์|%|คัน)|สัดส่วน)|สัดส่วน.*(?:ไฟฟ้า|ev|น้ำมัน)|(?:ไฟฟ้า|ev)\s*กับ\s*(?:รถ)?\s*น้ำมัน.*(?:ขาย|กี่)/i.test(s) && !/สต็อก|เหลือ|จอง|วิ่ง/.test(s)) return { kind: 'evmix' }
  if (/^(?:ลูกค้า)?\s*(?:สมาชิก)\s*(?:แต่ละ)?\s*(?:ระดับ|ขั้น)?.{0,6}(?:กี่คน|เท่าไหร่)|^(?:มี)?สมาชิก(?:ทั้งหมด)?กี่คน|^ระดับสมาชิก/.test(s)) return { kind: 'club' }
  const m = s.match(/^(?:คุณ)?([ก-๙A-Za-z]{2,20}(?:\s[ก-๙A-Za-z]{2,25})?)\s*(?:มี|เหลือ)\s*(?:กี่)?\s*แต้ม(?:สะสม)?\s*(?:เท่าไหร่|เท่าไร|กี่แต้ม|อยู่)?$/) || s.match(/^แต้ม(?:สะสม)?\s*(?:ของ)?\s*(?:คุณ)?([ก-๙A-Za-z]{2,20}(?:\s[ก-๙A-Za-z]{2,25})??)\s*(?:เท่าไหร่|เท่าไร|กี่แต้ม)?$/)
  if (m && !/^(?:ลูกค้า|ใคร|ทั้งหมด|สะสม|สมาชิก|ของ|ใช้|แลก|หมด)/.test(m[1])) return { kind: 'points', who: m[1].trim() }
  return null
}

/** ค่าที่ร้านต้องตั้งเอง ตั้งแล้วหรือยัง · v = ผลจาก loadShopSetup() · v[key] ว่าง = อ่านไม่ได้ */
export const shopSetup = (v = {}) => SETTINGS.map(({ key, path, label, btn, what, note }) => ({ key, path, label, btn, what, note, state: v[key] === true ? 'ok' : v[key] === false ? 'todo' : 'unknown' }))

export function setupText(rows = []) {
  const todo = rows.filter(r => r.state === 'todo'), un = rows.filter(r => r.state === 'unknown')
  const tail = un.length ? [`❔ ตรวจไม่ได้ตอนนี้: ${un.map(r => r.what).join(', ')}`] : []
  if (!todo.length) return [un.length ? '⚙️ ค่าที่ตรวจได้ตั้งครบแล้ว' : '✅ ค่าที่ร้านต้องตั้งเองครบแล้ว', ...tail].join('\n')
  return [`⚙️ ร้านยังไม่ได้ตั้ง ${todo.length} อย่าง`, ...todo.map(r => `• ${r.what}${r.note ? ` (${r.note})` : ''} — หน้า ${r.label} กด "${r.btn}"`), ...tail, '💡 ช่องไหนยังไม่ตั้ง หน้านั้นจะเว้นว่างไว้ ไม่ใส่ตัวเลขเดาให้'].join('\n')
}

export const settingText = h => `⚙️ ตั้ง${h.what}ได้ที่หน้า "${h.label}"\nกดปุ่ม "${h.btn}" ${h.at || 'บนหัวหน้านั้น (ในมือถืออาจอยู่ในปุ่ม ⋯)'}`

export const referralText = (tiers = []) => tiers.length
  ? ['🤝 รางวัลแนะนำเพื่อนของร้าน', ...tiers.map(t => `• ${t.name} แนะนำครบ ${t.min} คน ได้ ${baht(t.reward)}`)].join('\n')
  : '🤝 ร้านยังไม่ได้ตั้งระดับรางวัลแนะนำเพื่อน\n💡 ผู้จัดการตั้งได้ที่หน้าแนะนำเพื่อน กดปุ่ม "⚙ ตั้งระดับรางวัล"'

export function washText(services = {}, prices = {}) {
  const rows = Object.entries(services).filter(([k]) => prices[k] > 0)
  if (!rows.length) return '🚿 ร้านยังไม่ได้ตั้งราคาล้างรถ\n💡 ตั้งได้ที่หน้าคิวล้างรถ กดปุ่ม "⚙ ราคาบริการ"'
  return ['🚿 ราคาล้างรถของร้าน', ...rows.map(([k, s]) => `• ${s.label} ${baht(prices[k])} (ราว ${s.mins} นาที)`)].join('\n')
}

export function breakEvenText(f = {}) {
  const r = breakEven(f), miss = [f.fixed == null && 'ค่าใช้จ่ายร้าน', f.gross == null && 'ต้นทุนรถของคันที่ขาย'].filter(Boolean)
  if (r.units == null) return `⚖️ ยังคิดจุดคุ้มทุนไม่ได้ ${miss.length ? `เพราะในระบบยังไม่มี${miss.join('และ')}` : 'เพราะกำไรต่อคันเฉลี่ยยังไม่เป็นบวก'}\n💡 ใส่ตัวเลขเองในหน้าจุดคุ้มทุนได้เลย`
  const n = Number(f.actual) || 0
  return [`⚖️ ต้องขายเดือนละ ${r.units} คันถึงคุ้มทุน`, n >= r.units ? `✅ เดือนนี้ขายแล้ว ${n} คัน` : `เดือนนี้ขายแล้ว ${n} คัน ขาดอีก ${r.units - n} คัน`,
    `• ค่าใช้จ่ายเฉลี่ยเดือนละ ${baht(f.fixed)}`, `• กำไรขั้นต้นเฉลี่ยคันละ ${baht(f.gross)} (จาก ${f.grossN} คันที่กรอกต้นทุน)`,
    ...(has(f.service) ? [`• กำไรศูนย์บริการเดือนละ ${baht(f.service)}`] : []),
    ...(f.noPayroll ? ['⚠️ ยังไม่รวมเงินเดือน เพราะไม่มีรอบเงินเดือนในระบบ'] : [])].join('\n')
}

export function evMixText(mix, label = '6 เดือนล่าสุด') {
  if (!mix?.n) return `🔋 ยังไม่มีรถที่ขายใน ${label}`
  const un = mix.total[''] || 0, known = mix.n - un
  return [`🔋 รถที่ขาย ${label} ${mix.n} คัน`,
    ...Object.keys(FUEL_GROUPS).filter(g => g && mix.total[g]).map(g => `• ${FUEL_GROUPS[g]} ${mix.total[g]} คัน (${Math.round(mix.total[g] / known * 100)}%)`),
    ...(un ? [`ℹ️ อีก ${un} คันรุ่นในใบจองไม่พอจะรู้ชนิดพลังงาน`] : [])].join('\n')
}

export function clubText(members = [], club = {}) {
  if (!members.length) return '👥 ยังไม่มีลูกค้าที่ซื้อรถในระบบ'
  if (!club.ready || !club.tiers?.length) return `👥 มีลูกค้าที่ซื้อแล้ว ${members.length} คน แต่ร้านยังไม่ได้ตั้ง${club.ready ? 'ระดับสมาชิก' : 'กติกาแต้ม'}\n💡 ตั้งได้ที่หน้าสมาชิกลูกค้า กดปุ่ม "⚙ ตั้งกติกา"`
  const none = members.filter(m => !m.tier).length
  return [`👥 สมาชิก ${members.length} คน`, ...[...club.tiers].reverse().map(t => `${t.icon} ${t.name} ${members.filter(m => m.tier?.name === t.name).length} คน`), ...(none ? [`👤 ยังไม่ถึงระดับแรก ${none} คน`] : [])].join('\n')
}

export function pointsText(who, members = [], club = {}) {
  const k = s => String(s || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '').toLowerCase()
  const hit = members.filter(m => k(m.name).startsWith(k(who)))
  if (!hit.length) return `👤 ไม่พบ "${who}" ในรายชื่อลูกค้าที่ซื้อรถแล้ว`
  if (hit.length > 1) return [`👥 มีลูกค้าชื่อ ${who} ${hit.length} คน`, ...hit.slice(0, 6).map(m => `• ${m.name}${club.ready ? ` ${m.balance.toLocaleString('en-US')} แต้ม` : ''}`)].join('\n')
  const m = hit[0]
  if (!club.ready) return `👤 ${m.name} ซื้อรวม ${baht(m.spend)}\nร้านยังไม่ได้ตั้งกติกาแต้ม จึงยังไม่มีแต้ม`
  return [`${m.tier?.icon || '👤'} ${m.name} มี ${m.balance.toLocaleString('en-US')} แต้ม${m.tier ? ` · ระดับ ${m.tier.name}` : ''}`,
    ...(m.next ? [`ขาดอีก ${(m.next.min - m.earned).toLocaleString('en-US')} แต้มถึงระดับ ${m.next.name}`] : []),
    ...(club.rewards || []).filter(r => r.points <= m.balance).slice(-3).map(r => `🎁 แลก ${r.name} ได้ (${r.points.toLocaleString('en-US')} แต้ม)`)].join('\n')
}
