/**
 * Vehicle Database — ข้อมูลรถทุกยี่ห้อที่ขายในประเทศไทย
 * Route: /dms/vehicle-db
 */
import { logCarPrice } from '../../utils/carPriceSave.js'
import { keepOpt } from '../../utils/keepOpt.js'
import {
  BRANDS, FUEL_TYPES, searchVehicles, getVehicles,
  loadOverrides, loadAdditions, loadDeletions,
  saveOverride, clearOverride, saveAddition, deleteVehicle,
  restoreDeleted, resetUserData, exportUserData, importUserData,
} from '../../data/vehicleDatabase.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { askJsonPrompt, isAiEnabled } from '../../utils/ai.js'
import { todayBangkok } from '../../utils/format.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { splitAiChanges } from '../../utils/aiSpecMerge.js'

// เฉพาะ Owner/Admin เท่านั้นที่ทำ action ทำลาย/เขียนทับข้อมูลทั้งฐานได้ (ลบรุ่นรถ / batch-overwrite ด้วย AI)
// ใช้ pattern เดียวกับ src/pages/settings/DataRetention.js (canManage = ROLES.includes(myRole))
const CATALOG_MANAGE_ROLES = ['owner', 'admin']

const FUEL_LABELS = { Petrol:'เบนซิน', Diesel:'ดีเซล', Hybrid:'ไฮบริด', 'PHEV':'PHEV', BEV:'ไฟฟ้า 100%' }
const FUEL_COLORS = { Petrol:'var(--text-muted)', Diesel:'var(--warning)', Hybrid:'var(--success)', PHEV:'var(--primary)', BEV:'var(--accent)' }
const TYPE_ICONS = { sedan:'🚗', suv:'🚙', pickup:'🛻', mpv:'🚌', hatchback:'🚗', roadster:'🏎' }

function fuelBadge(fuel) {
  if (!fuel) return ''
  const c = FUEL_COLORS[fuel] || 'var(--text-muted)'
  const l = FUEL_LABELS[fuel] || fuel
  return '<span style="font-size:0.6rem;padding:2px 7px;border-radius:10px;background:' + c + '22;color:' + c + ';font-weight:700;border:1px solid ' + c + '44">' + l + '</span>'
}

function priceStr(p) {
  return p >= 1000000 ? (p / 1000000).toFixed(2) + ' ล.' : (p / 1000).toFixed(0) + 'K'
}

// (v1.0.1303) ข้อมูลรุ่นรถมาจากแอดมินเพิ่มเอง/ผล AI ด้วย — escape ทุกช่องข้อความก่อนใส่ลง HTML (ตัวเลขคงเดิม)
function escVeh(v) {
  const out = {}
  for (const [k, x] of Object.entries(v || {})) out[k] = typeof x === 'string' ? __escA(x) : Array.isArray(x) ? x.map(y => typeof y === 'string' ? __escA(y) : y) : x
  return out
}

function carCard(raw) {
  const v = escVeh(raw)
  const icon = TYPE_ICONS[v.bodyType] || '🚗'
  const rangeHtml = v.fuel === 'BEV' || v.fuel === 'PHEV'
    ? '<div style="font-size:0.64rem;color:color-mix(in srgb, #00b4d8 62%, var(--text))">⚡ ' + (v.range > 0 ? v.range + ' km' : 'PHEV ' + v.battery) + '</div>'
    : '<div style="font-size:0.64rem;color:var(--success)">⛽ ' + (v.fuelEconomy || '-') + '</div>'
  return '<div class="card vehicle-card" data-id="' + v.id + '" style="padding:14px;cursor:pointer;transition:transform .15s;margin-bottom:0">' +
    '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px">' +
      '<div style="font-size:1.1rem">' + icon + '</div>' +
      '<div style="display:flex;flex-direction:column;gap:3px;align-items:flex-end">' + fuelBadge(v.fuel) + verifiedBadge(v) + '</div>' +
    '</div>' +
    '<div style="font-weight:800;font-size:0.82rem;color:var(--text);margin-bottom:1px">' + v.brand + '</div>' +
    '<div style="font-size:0.78rem;font-weight:600;margin-bottom:2px">' + v.model + '</div>' +
    '<div style="font-size:0.65rem;color:var(--text-muted);margin-bottom:8px;line-height:1.3">' + v.variant + '</div>' +
    rangeHtml +
    '<div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center">' +
      '<div>' +
        '<div style="font-size:0.65rem;color:var(--text-muted)">ราคา</div>' +
        '<div style="font-size:0.92rem;font-weight:900;color:var(--primary)">฿' + priceStr(v.price) + '</div>' +
      '</div>' +
      '<div style="font-size:0.65rem;color:var(--text-muted);text-align:right">' + [v.year ? 'ปี ' + v.year : '', v.seats ? v.seats + ' ที่นั่ง' : ''].filter(Boolean).join('<br>') + '</div>' +
    '</div>' +
  '</div>'
}

function safetyRows(arr) {
  return arr.map(s => '<div style="font-size:0.74rem;padding:4px 0;border-bottom:1px solid var(--border-subtle)">✅ ' + s + '</div>').join('')
}
function techRows(arr) {
  return arr.map(t => '<div style="font-size:0.74rem;padding:4px 0;border-bottom:1px solid var(--border-subtle)">🔧 ' + t + '</div>').join('')
}
function bulletRows(arr, icon) {
  if (!arr || !arr.length) return ''
  return arr.map(t => '<div style="font-size:0.74rem;padding:4px 0;border-bottom:1px solid var(--border-subtle);line-height:1.4">' + icon + ' ' + t + '</div>').join('')
}
function prosConsBox(title, arr, icon, color) {
  if (!arr || !arr.length) return ''
  return '<div style="flex:1;background:var(--surface-2);border-radius:8px;padding:10px;border-top:3px solid ' + color + '">' +
    '<div style="font-weight:700;font-size:0.74rem;margin-bottom:6px;color:' + color + '">' + title + '</div>' +
    arr.map(t => '<div style="font-size:0.72rem;padding:3px 0;line-height:1.4">' + icon + ' ' + t + '</div>').join('') +
  '</div>'
}
function colorDots(arr) {
  return arr.map(c => '<span style="display:inline-block;padding:2px 8px;margin:2px;font-size:0.64rem;background:var(--surface-2);border-radius:10px">' + c + '</span>').join('')
}

function specRow(label, val) {
  if (!val && val !== 0) return ''
  return '<tr>' +
    '<td style="padding:6px 10px;font-size:0.72rem;color:var(--text-muted);width:40%">' + label + '</td>' +
    '<td style="padding:6px 10px;font-size:0.74rem;font-weight:600">' + val + '</td>' +
  '</tr>'
}

function buildModal(raw) {
  const v = escVeh(raw)
  const icon = TYPE_ICONS[v.bodyType] || '🚗'
  const evSection = (v.fuel === 'BEV' || v.fuel === 'PHEV')
    ? specRow('แบตเตอรี่', v.battery) +
      specRow(v.fuel === 'PHEV' ? 'ระยะทางไฟฟ้า' : 'ระยะทาง (NEDC/CLTC)', v.range > 0 ? v.range + ' km' : '-') +
      specRow('ชาร์จ AC (Onboard)', v.chargeAC ? v.chargeAC + ' kW' : '') +
      specRow('ชาร์จเร็ว DC (สูงสุด)', v.chargeDC ? v.chargeDC + ' kW' : '') +
      specRow('เวลาชาร์จเร็ว', v.chargeTime || '') +
      (v.fuel === 'PHEV' ? specRow('ถังน้ำมัน', v.fuelTank ? v.fuelTank + ' ลิตร' : '') : '')
    : specRow('อัตราสิ้นเปลือง', v.fuelEconomy) + specRow('ถังน้ำมัน', v.fuelTank ? v.fuelTank + ' ลิตร' : '')

  const body = '<div style="font-size:0.82rem">' +
    '<div style="background:var(--surface-2);padding:12px;border-radius:8px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center">' +
      '<div>' +
        '<div style="font-size:1.3rem;font-weight:900">' + icon + ' ' + v.brand + ' ' + v.model + '</div>' +
        '<div style="font-size:0.76rem;color:var(--text-muted)">' + [v.variant, v.year ? 'ปี ' + v.year : ''].filter(Boolean).join(' · ') + '</div>' +
      '</div>' +
      fuelBadge(v.fuel) +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:12px">' +
      '<div class="card" style="padding:10px;text-align:center"><div style="font-size:0.64rem;color:var(--text-muted)">ราคาเริ่มต้น</div><div style="font-size:1rem;font-weight:900;color:var(--primary)">฿' + v.priceMin.toLocaleString() + '</div></div>' +
      '<div class="card" style="padding:10px;text-align:center"><div style="font-size:0.64rem;color:var(--text-muted)">ราคาสูงสุด</div><div style="font-size:1rem;font-weight:900;color:var(--warning)">฿' + v.priceMax.toLocaleString() + '</div></div>' +
      '<div class="card" style="padding:10px;text-align:center"><div style="font-size:0.64rem;color:var(--text-muted)">ที่นั่ง</div><div style="font-size:1rem;font-weight:900;color:var(--success)">' + v.seats + ' ที่นั่ง</div></div>' +
    '</div>' +
    (v.ncap ? '<div style="background:var(--surface-2);--tone:var(--success);padding:8px 12px;border-radius:6px;margin-bottom:8px;font-size:0.74rem"><strong style="color:var(--success)">🏆 ผลทดสอบความปลอดภัย (NCAP):</strong> ' + v.ncap + '</div>' : '') +
    (v.ecoSticker ? '<div style="background:var(--surface-2);--tone:var(--warning);padding:8px 12px;border-radius:6px;margin-bottom:12px;font-size:0.74rem"><strong style="color:var(--warning)">🌱 ECO Sticker:</strong> ' + v.ecoSticker + '</div>' : '') +
    '<div class="dash-h" style="font-weight:700;font-size:0.76rem;margin-bottom:6px;color:var(--primary)"><span class="fx-chip fx-chip-sm">⚙️</span> สเปคเครื่องยนต์/ระบบขับเคลื่อน</div>' +
    '<table style="width:100%;border-collapse:collapse;margin-bottom:12px;background:var(--surface-2);border-radius:8px;overflow:hidden">' +
      '<tbody>' +
      specRow('เครื่องยนต์', v.engine) +
      specRow('กำลัง', v.power + ' แรงม้า') +
      specRow('แรงบิด', v.torque + ' Nm') +
      specRow('เกียร์', v.transmission) +
      specRow('ขับเคลื่อน', v.drivetrain) +
      specRow('เชื้อเพลิง', FUEL_LABELS[v.fuel] || v.fuel) +
      evSection +
      specRow('CO₂ (g/km)', v.co2 === 0 ? '0 (BEV)' : v.co2) +
      '</tbody>' +
    '</table>' +
    '<div class="dash-h" style="font-weight:700;font-size:0.76rem;margin-bottom:6px;color:var(--primary)"><span class="fx-chip fx-chip-sm">📐</span> ขนาดตัวรถ</div>' +
    '<table style="width:100%;border-collapse:collapse;margin-bottom:12px;background:var(--surface-2);border-radius:8px;overflow:hidden">' +
      '<tbody>' +
      specRow('ความยาว × กว้าง × สูง', v.length + ' × ' + v.width + ' × ' + v.height + ' mm') +
      specRow('ระยะฐานล้อ', v.wheelbase + ' mm') +
      specRow('น้ำหนักรถ', v.weight + ' kg') +
      specRow('ความจุท้ายรถ', v.bootSpace ? v.bootSpace + ' ลิตร' : '') +
      specRow('ที่เก็บของด้านหน้า (Frunk)', v.frunk ? v.frunk + ' ลิตร' : '') +
      specRow('ระยะต่ำสุดจากพื้น', v.groundClearance ? v.groundClearance + ' mm' : '') +
      specRow('ถุงลมนิรภัย', v.airbags ? v.airbags + ' ใบ' : '') +
      specRow('ลากจูงสูงสุด', v.towCapacity ? v.towCapacity.toLocaleString() + ' kg' : '') +
      '</tbody>' +
    '</table>' +
    '<div class="dash-h" style="font-weight:700;font-size:0.76rem;margin-bottom:6px;color:var(--primary)"><span class="fx-chip fx-chip-sm">🛡</span> ระบบความปลอดภัย</div>' +
    '<div style="background:var(--surface-2);padding:10px;border-radius:8px;margin-bottom:12px">' + safetyRows(v.safety) + '</div>' +
    '<div class="dash-h" style="font-weight:700;font-size:0.76rem;margin-bottom:6px;color:var(--primary)"><span class="fx-chip fx-chip-sm">🔧</span> เทคโนโลยี / อุปกรณ์</div>' +
    '<div style="background:var(--surface-2);padding:10px;border-radius:8px;margin-bottom:12px">' + techRows(v.tech) + '</div>' +
    (v.adas && v.adas.length
      ? '<div class="dash-h" style="font-weight:700;font-size:0.76rem;margin-bottom:6px;color:var(--primary)"><span class="fx-chip fx-chip-sm">🤖</span> ระบบขับขี่อัจฉริยะ (ADAS)</div>' +
        '<div style="background:var(--surface-2);padding:10px;border-radius:8px;margin-bottom:12px">' + bulletRows(v.adas, '🤖') + '</div>'
      : '') +
    '<div class="dash-h" style="font-weight:700;font-size:0.76rem;margin-bottom:6px;color:var(--primary)"><span class="fx-chip fx-chip-sm">🎨</span> สีภายนอก</div>' +
    '<div style="margin-bottom:12px">' + colorDots(v.colors) + '</div>' +
    (v.interiorColors && v.interiorColors.length
      ? '<div class="dash-h" style="font-weight:700;font-size:0.76rem;margin-bottom:6px;color:var(--primary)"><span class="fx-chip fx-chip-sm">🪑</span> สีภายใน</div>' +
        '<div style="margin-bottom:12px">' + colorDots(v.interiorColors) + '</div>'
      : '') +
    ((v.strengths && v.strengths.length) || (v.weaknesses && v.weaknesses.length)
      ? '<div style="display:flex;gap:8px;margin-bottom:12px">' +
          prosConsBox('💪 จุดแข็ง', v.strengths, '▸', 'var(--success)') +
          prosConsBox('🔻 จุดอ่อน', v.weaknesses, '▸', 'var(--warning)') +
        '</div>'
      : '') +
    ((v.pros && v.pros.length) || (v.cons && v.cons.length)
      ? '<div style="display:flex;gap:8px;margin-bottom:12px">' +
          prosConsBox('👍 ข้อดี', v.pros, '✓', 'var(--primary)') +
          prosConsBox('👎 ข้อเสีย', v.cons, '✗', 'var(--danger)') +
        '</div>'
      : '') +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' +
      '<div class="card" style="padding:10px"><div style="font-size:0.64rem;color:var(--text-muted)">การรับประกัน</div><div style="font-size:0.74rem;font-weight:600">' + v.warranty + '</div></div>' +
      '<div class="card" style="padding:10px"><div style="font-size:0.64rem;color:var(--text-muted)">ผู้นำเข้า / ประกอบ</div><div style="font-size:0.74rem;font-weight:600">' + v.importer + ' · ' + v.origin + '</div></div>' +
    '</div>' +
  '</div>'

  return { title: icon + ' ' + v.brand + ' ' + v.model + ' ' + v.variant, body }
}

// ── AI Live Lookup: ดึงข้อมูลรถคันไหนก็ได้แบบ real-time ─────────────────────────
// SECURITY FIX (v1.0.357 — ตรวจโดย audit dms/*): เดิมฟังก์ชันนี้เรียก Anthropic API "ตรงจาก browser"
// โดยอ่าน API key จาก localStorage.getItem('sk_claude_api_key') แล้วส่งขึ้น header x-api-key ตรงๆจาก
// client — เป็นช่องโหว่ความปลอดภัย/ต้นทุนจริง ใครก็เปิด DevTools/มีสิทธิ์เข้าเครื่อง หรือโจมตี XSS จุดใด
// ในแอปได้ ก็ดึง key นี้ออกไปยิง Anthropic API แทนเจ้าของ key แบบไม่จำกัดได้ทันที (ปัญหาเดียวกับที่
// src/utils/ai.js เคยแก้ไปแล้วสำหรับ Gemini — SEC-006) แก้แล้วโดยเปลี่ยนมาเรียก Gemini ผ่าน
// utils/ai.js's askJsonPrompt() (Cloudflare Worker proxy เดิม, ยืนยันตัวตนด้วย Firebase ID token ของ
// ผู้ใช้ที่ล็อกอินจริง — ไม่มี API key ค้างอยู่ฝั่ง browser เลย) แทน — เลือกเส้นทางนี้ตามที่เจ้าของระบบ
// ยืนยันไว้ (ไม่ได้เพิ่ม route Anthropic ใหม่ใน worker เพราะไม่จำเป็น Gemini ตอบได้เทียบเท่าสำหรับงานนี้)
// คุณภาพคำตอบเปลี่ยนจาก Claude เป็น Gemini — ควรลองใช้งานจริงเทียบผลก่อน (เช่น "AI ค้นหา" ชื่อรถที่รู้จักดี
// กับรถที่ออกใหม่/หายาก) แล้วปรับ prompt เพิ่มได้ถ้าคำตอบยังไม่แม่นพอ
const AI_SCHEMA = 'brand, model, variant, year, type, fuel(Petrol|Diesel|Hybrid|PHEV|BEV), bodyType(sedan|suv|pickup|mpv|hatchback|roadster), price, priceMin, priceMax (THB), engine, power(hp number), torque(Nm number), transmission, drivetrain, battery(string e.g. "60 kWh" or ""), range(km number, 0 if ICE), length, width, height, wheelbase, weight, seats, bootSpace(L), frunk(L front trunk, 0 if none), fuelTank(L, 0 if BEV), groundClearance(mm), airbags(number), towCapacity(kg, 0 if none), chargeAC(kW onboard AC charger, 0 if ICE), chargeDC(kW DC fast charge peak, 0 if ICE), chargeTime(string e.g "DC 30→80% ~30 นาที" Thai, "" if ICE), fuelEconomy(string e.g "15 km/L" or ""), co2(number, 0 if BEV), safety(array of strings — list ALL airbags/ABS/ESP/AEB etc), tech(array of strings), adas(array of intelligent-driving/ADAS feature strings in Thai), ncap(string — ASEAN/Euro NCAP star rating + year + scores if known, Thai), ecoSticker(string — Thai ECO Sticker info: CO2 g/km + emission, "" if unknown), warranty(string), colors(array of exterior colors), interiorColors(array of interior color names), strengths(array 3-4 จุดแข็ง Thai), weaknesses(array 3-4 จุดอ่อน Thai), pros(array 3-4 ข้อดี Thai), cons(array 3-4 ข้อเสีย Thai), importer, origin'

async function callClaudeJSON(prompt, maxTokens) {
  const text = await askJsonPrompt(prompt, maxTokens || 2000)
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) { const e = new Error('PARSE'); e.code = 'PARSE'; throw e }
  return JSON.parse(m[0])
}

// (v1.0.3301) ไม่แน่ใจ = เว้นว่าง ดีกว่าเดาสเปกหรือราคาให้ลูกค้า
const AI_FIELD_TH = { price: 'ราคา', priceMin: 'ราคาเริ่มต้น', priceMax: 'ราคาสูงสุด', year: 'ปี', type: 'ประเภท', fuel: 'พลังงาน', bodyType: 'ตัวถัง', engine: 'เครื่องยนต์/มอเตอร์', power: 'กำลัง (แรงม้า)', torque: 'แรงบิด (Nm)', transmission: 'เกียร์', drivetrain: 'ระบบขับเคลื่อน', battery: 'แบตเตอรี่', range: 'ระยะวิ่ง (กม.)', length: 'ยาว', width: 'กว้าง', height: 'สูง', wheelbase: 'ฐานล้อ', weight: 'น้ำหนัก', seats: 'ที่นั่ง', bootSpace: 'ที่เก็บของท้าย', frunk: 'ที่เก็บของหน้า', fuelTank: 'ถังน้ำมัน', groundClearance: 'ระยะต่ำสุดถึงพื้น', airbags: 'ถุงลม', towCapacity: 'น้ำหนักลากจูง', chargeAC: 'ชาร์จ AC (kW)', chargeDC: 'ชาร์จ DC (kW)', chargeTime: 'เวลาชาร์จ', colors: 'สีภายนอก', interiorColors: 'สีภายใน', strengths: 'จุดแข็ง', weaknesses: 'จุดอ่อน', pros: 'ข้อดี', cons: 'ข้อเสีย', safety: 'ความปลอดภัย', tech: 'เทคโนโลยี', adas: 'ระบบช่วยขับ', ncap: 'NCAP', ecoSticker: 'ฉลากประหยัดพลังงาน', warranty: 'รับประกัน', fuelEconomy: 'อัตราสิ้นเปลือง', co2: 'CO₂ (กรัม/กม.)', importer: 'ผู้จำหน่าย', origin: 'ประเทศผลิต' }
const AI_NO_GUESS = 'ห้ามเดา: ฟิลด์ไหนไม่แน่ใจ โดยเฉพาะราคา ให้ใส่ "" (หรือ 0 ถ้าเป็นตัวเลข) และห้ามเปลี่ยนค่าเดิมถ้าไม่มั่นใจว่าผิด. '

async function aiLookup(queryText) {
  const prompt = 'คุณคือฐานข้อมูลรถยนต์ที่ขายในประเทศไทยที่แม่นยำที่สุด (ใช้ข้อมูลล่าสุดที่คุณรู้). ' + AI_NO_GUESS +
    'ผู้ใช้ค้นหา: "' + queryText + '". ' +
    'ตอบกลับเป็น JSON object เดียวของรถรุ่นย่อยที่ตรงที่สุดที่ขายในไทย โดยใช้ฟิลด์เหล่านี้ (ค่าตัวเลขให้เป็น number ไม่ใส่คอมมา): ' +
    AI_SCHEMA +
    '. ราคาเป็นบาท. ถ้าไม่ใช่รถไฟฟ้าให้ battery="" range=0 chargeAC=0 chargeDC=0. ' +
    'ห้ามมีข้อความอื่นนอก JSON. ถ้าไม่รู้จักรถคันนี้ให้ตอบ {"error":"not_found"}.'
  // AI_SCHEMA มีฟิลด์ประมาณ 30 ฟิลด์ + array ย่อยอีก 9 ชุด (safety/tech/adas/colors/pros/cons ฯลฯ) — 1800
  // token เดิมไม่พอสำหรับรถที่มีข้อมูลจริงเยอะ (เช่น Tesla Model Y) ทำให้ Gemini ตอบ JSON ไม่ทันจบก่อนโดนตัด
  // (finishReason: MAX_TOKENS) แล้ว regex หา "{...}" ไม่เจอวงเล็บปิด โดน error PARSE ทุกครั้งที่ทดสอบจริง
  const obj = await callClaudeJSON(prompt, 4000)
  if (obj.error) { const e = new Error('NOT_FOUND'); e.code = 'NOT_FOUND'; throw e }
  obj.id = 'AI_' + Date.now()
  return obj
}

// ตรวจสอบ/อัปเดตข้อมูลรถที่มีอยู่ ด้วย AI — คืน { vehicle, changes[] }
async function aiVerifyVehicle(v) {
  const prompt = 'คุณคือผู้เชี่ยวชาญข้อมูลรถยนต์ที่ขายในประเทศไทย (อ้างอิงสเปก official ผู้ผลิต + สื่อ + รีวิวจริง). ' + AI_NO_GUESS +
    'นี่คือข้อมูลรถในฐานข้อมูล (JSON):\n' + JSON.stringify(v) + '\n' +
    'งานของคุณ: ตรวจสอบทุกฟิลด์ว่าตรงกับความจริงของรถรุ่นย่อยนี้ที่ขายในไทยหรือไม่ แก้ไขฟิลด์ที่ผิด และเติม/ขยายฟิลด์ที่ยังไม่ละเอียดพอ (เช่น safety, adas, ncap, ecoSticker, strengths, weaknesses, pros, cons, colors, interiorColors). ' +
    'ใช้ชุดฟิลด์: ' + AI_SCHEMA + ', chargeTime. ' +
    'ตอบเป็น JSON เท่านั้น รูปแบบ: {"vehicle": {ออบเจ็กต์รถที่ถูกต้องครบทุกฟิลด์ คง id เดิม}, "changes": [{"field":"ชื่อฟิลด์","old":"ค่าเดิม","new":"ค่าใหม่","reason":"เหตุผลสั้นๆภาษาไทย"}]}. ' +
    'ถ้าทุกอย่างถูกต้องแล้วให้ changes เป็น []. ห้ามมีข้อความนอก JSON.'
  // ใหญ่กว่า aiLookup อีก เพราะต้องได้ทั้ง vehicle object เต็ม + changes array ในคำตอบเดียว
  const result = await callClaudeJSON(prompt, 6000)
  if (result.vehicle) result.vehicle.id = v.id
  return result
}

function verifiedBadge(v) {
  if (!v._verifiedBy) return ''
  const c = v._verifiedBy === 'AI' ? 'var(--accent)' : 'var(--success)'
  const icon = v._verifiedBy === 'AI' ? '🤖' : '✅'
  return '<span style="font-size:0.55rem;padding:1px 6px;border-radius:8px;background:' + c + '22;color:' + c + ';font-weight:700;border:1px solid ' + c + '55">' + icon + ' verified</span>'
}

function downloadJSON(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename; document.body.appendChild(a); a.click()
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url) }, 100)
}
function blankVehicle() {
  return {
    id: 'NEW_' + Date.now(), brand: '', model: '', variant: '', year: new Date().getFullYear(), type: 'SUV', fuel: 'BEV', bodyType: 'suv',
    price: 0, priceMin: 0, priceMax: 0, engine: '', power: 0, torque: 0, transmission: '', drivetrain: '', battery: '', range: 0,
    length: 0, width: 0, height: 0, wheelbase: 0, weight: 0, seats: 5,
    bootSpace: 0, frunk: 0, fuelTank: 0, groundClearance: 0, airbags: 0, towCapacity: 0, chargeAC: 0, chargeDC: 0, chargeTime: '',
    fuelEconomy: '', co2: 0, safety: [], tech: [], adas: [], ncap: '', ecoSticker: '', warranty: '',
    colors: [], interiorColors: [], strengths: [], weaknesses: [], pros: [], cons: [], importer: '', origin: '',
  }
}

export default async function VehicleDatabasePage(container) {
  const myGen = container.__routerGen
  const myRole = getState('role') || getState('user')?.role || 'staff'
  const canManageCatalog = CATALOG_MANAGE_ROLES.includes(myRole)
  let filter = { brand: '', fuel: '', query: (new URLSearchParams(location.search).get('q') || '').slice(0, 60) } // (v1.0.1068) เปิดจาก LAMI พร้อมรุ่นที่ถาม
  let viewMode = 'grid'
  let WV = getVehicles() // (ฐาน + เพิ่ม) − ลบ + override — cache โหลดจาก Firestore ตอน bootstrap

  function refreshWV() { WV = getVehicles() }

  function getFiltered() {
    return WV.filter(v => {
      if (filter.brand && v.brand !== filter.brand) return false
      if (filter.fuel && v.fuel !== filter.fuel) return false
      if (filter.query) {
        const q = filter.query.toLowerCase()
        return (v.brand + ' ' + v.model + ' ' + v.variant).toLowerCase().includes(q)
      }
      return true
    })
  }

  function brandOpts() {
    const brands = [...new Set(WV.map(v => v.brand))].sort()
    return '<option value="">ทุกยี่ห้อ</option>' +
      brands.map(b => '<option value="' + __escA(b) + '" ' + (filter.brand === b ? 'selected' : '') + '>' + __escA(b) + '</option>').join('')
  }

  function fuelOpts() {
    return '<option value="">ทุกประเภท</option>' +
      FUEL_TYPES.map(f => '<option value="' + f + '" ' + (filter.fuel === f ? 'selected' : '') + '>' + (FUEL_LABELS[f] || f) + '</option>').join('')
  }

  function fuelTabBtns() {
    const tabs = [['','ทั้งหมด'],['BEV','ไฟฟ้า'],['Hybrid','ไฮบริด'],['PHEV','PHEV'],['Petrol','เบนซิน'],['Diesel','ดีเซล']]
    return tabs.map(([k, l]) =>
      '<button class="btn btn-sm ' + (filter.fuel === k ? 'btn-primary' : 'btn-secondary') + ' fuel-tab" data-fuel="' + k + '">' + l + '</button>'
    ).join('')
  }

  function statCard(l, v, c) {
    return '<div class="card" style="padding:12px 14px">' +
      '<div style="font-size:0.68rem;color:var(--text-muted)">' + l + '</div>' +
      '<div style="font-size:1.1rem;font-weight:900;color:color-mix(in srgb, ' + c + ' 62%, var(--text));margin-top:2px">' + v + '</div>' +
    '</div>'
  }

  function render() {
    const filtered = getFiltered()
    const evCount = WV.filter(v => v.fuel === 'BEV').length
    const hybridCount = WV.filter(v => v.fuel === 'Hybrid' || v.fuel === 'PHEV').length
    const brandCount = [...new Set(WV.map(v => v.brand))].length

    const gridHtml = filtered.length === 0
      ? '<div style="text-align:center;padding:40px;color:var(--text-muted)">ไม่พบรถที่ค้นหา</div>'
      : '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px">' +
          filtered.map(v => carCard(v)).join('') +
        '</div>'

    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🚘 Vehicle Database</div>
            <div class="page-subtitle">ข้อมูลรถทุกยี่ห้อที่ขายในประเทศไทย · ราคา สเปค ครบถ้วน</div>
          </div>
          <div class="page-actions" style="flex-wrap:wrap;justify-content:flex-end">
            <input type="text" id="search-input" placeholder="ค้นหา ยี่ห้อ รุ่น รุ่นย่อย..." value="${__escA(filter.query)}"
              style="padding:6px 12px;border:1px solid var(--border);border-radius:8px;background:var(--surface-2);color:var(--text);font-size:0.78rem;width:220px">
            <button class="btn btn-primary" id="ai-lookup-btn">🤖 ค้นด้วย AI</button>
            ${canManageCatalog ? '<button class="btn btn-secondary" id="ai-batch-btn">✨ ตรวจทั้งหมดด้วย AI</button>' : ''}
            <button class="btn btn-secondary" id="add-vehicle-btn">+ เพิ่มรถ</button>
            <button class="btn btn-secondary" id="data-mgr-btn">💾 ข้อมูล</button>
          </div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px">
          ${statCard('🚗 รุ่นทั้งหมด', WV.length + ' รุ่น', 'var(--primary)')}
          ${statCard('🏭 ยี่ห้อ', brandCount + ' ยี่ห้อ', 'var(--warning)')}
          ${statCard('⚡ รถไฟฟ้า (BEV)', evCount + ' รุ่น', 'var(--accent)')}
          ${statCard('✅ ยืนยันข้อมูลแล้ว', WV.filter(v => v._verifiedBy).length + ' รุ่น', 'var(--success)')}
        </div>

        <div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap">
          ${fuelTabBtns()}
          <select id="brand-select" style="padding:5px 10px;border:1px solid var(--border);border-radius:8px;background:var(--surface-2);color:var(--text);font-size:0.74rem">
            ${brandOpts()}
          </select>
          <span style="margin-left:auto;font-size:0.74rem;color:var(--text-muted);padding:6px 0">พบ <strong>${filtered.length}</strong> รุ่น</span>
        </div>

        ${gridHtml}
      </div>`)

    container.querySelectorAll('.fuel-tab').forEach(b => b.addEventListener('click', () => {
      filter.fuel = b.dataset.fuel
      render()
    }))

    const brandSel = document.getElementById('brand-select')
    brandSel?.addEventListener('change', () => { filter.brand = brandSel.value; render() })

    const searchInput = document.getElementById('search-input')
    searchInput?.addEventListener('input', () => { filter.query = searchInput.value; render() })

    container.querySelectorAll('.vehicle-card').forEach(card => card.addEventListener('click', () => {
      const v = WV.find(x => x.id === card.dataset.id)
      if (!v) return
      openVehicleModal(v)
    }))

    document.getElementById('ai-lookup-btn')?.addEventListener('click', openAiLookup)
    document.getElementById('ai-batch-btn')?.addEventListener('click', runBatchVerify)
    document.getElementById('add-vehicle-btn')?.addEventListener('click', () => openAdminEdit(blankVehicle(), true))
    document.getElementById('data-mgr-btn')?.addEventListener('click', openDataManager)
  }

  function openAiLookup() {
    const body = '<div style="font-size:0.82rem">' +
      '<div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:10px">' +
        '🤖 ค้นหารถ <strong>คันไหนก็ได้</strong>ที่ขายในไทย — พิมพ์ยี่ห้อ+รุ่น+รุ่นย่อย แล้ว AI จะดึงสเปคและราคาล่าสุดให้แบบเรียลไทม์' +
      '</div>' +
      '<input type="text" id="ai-q" placeholder="เช่น Tesla Model Y Long Range, Toyota Yaris Ativ Smart, Denza D9..." ' +
        'style="width:100%;padding:10px 12px;border:1px solid var(--border);border-radius:8px;background:var(--surface-2);color:var(--text);font-size:0.82rem">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' +
        ['Tesla Model Y','Denza D9','BYD Seal AWD','Toyota Yaris Ativ','XPeng X9','Zeekr 001'].map(s =>
          '<button class="btn btn-sm btn-secondary ai-chip" data-q="' + s + '">' + s + '</button>').join('') +
      '</div>' +
      '<div id="ai-status" style="margin-top:12px;font-size:0.78rem;color:var(--text-muted)"></div>' +
    '</div>'

    openModal({
      title: '🤖 AI Live Lookup — ค้นรถทุกคันในไทย',
      size: 'md',
      body,
      confirmText: '🔍 ค้นหา',
      onConfirm: () => { runAiSearch(); return false },
    })

    setTimeout(() => {
      const input = document.getElementById('ai-q')
      input?.focus()
      input?.addEventListener('keydown', e => { if (e.key === 'Enter') runAiSearch() })
      document.querySelectorAll('.ai-chip').forEach(c => c.addEventListener('click', () => {
        const q = document.getElementById('ai-q'); if (!q) return
        q.value = c.dataset.q
        runAiSearch()
      }))
    }, 50)
  }

  async function runAiSearch() {
    const input = document.getElementById('ai-q')
    const status = document.getElementById('ai-status')
    const q = input?.value?.trim()
    if (!q) { if (status) status.innerHTML = '<span style="color:var(--warning)">⚠️ กรุณาพิมพ์ชื่อรถ</span>'; return }
    if (status) status.innerHTML = '⏳ กำลังค้นหา <strong>' + __escA(q) + '</strong> ผ่าน AI...'
    try {
      const v = await aiLookup(q)
      if (container.__routerGen !== myGen) return
      const { title, body } = buildModal(v)
      openModal({
        title: '🤖 ' + title,
        size: 'lg',
        body: '<div style="font-size:0.66rem;color:var(--warning);margin-bottom:8px;padding:6px 10px;background:var(--surface-2);border-radius:6px">⚠️ ข้อมูลจาก AI — โปรดตรวจสอบราคา/โปรโมชั่นล่าสุดกับโชว์รูมอีกครั้ง</div>' + body,
        confirmText: '➕ เพิ่มเข้าฐานข้อมูล',
        cancelText: 'ปิด',
        onConfirm: async () => {
          v.id = 'AI_ADD_' + Date.now()
          try {
            await saveAddition(v); refreshWV()
            showToast('➕ เพิ่ม ' + v.brand + ' ' + v.model + ' (จาก AI) เข้าฐานข้อมูลแล้ว', 'success')
            render()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        },
      })
      showToast('✅ พบข้อมูล ' + v.brand + ' ' + v.model, 'success')
    } catch (err) {
      let msg = '❌ ค้นหาไม่สำเร็จ'
      if (err.code === 'NOT_ENABLED') msg = '🔑 ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้งาน AI'
      else if (err.code === 'NOT_FOUND') msg = '🔍 ไม่พบรถรุ่นนี้ในตลาดไทย ลองพิมพ์ให้ชัดเจนขึ้น'
      else if (err.code === 'PARSE') msg = '⚠️ AI ตอบไม่ครบ/ไม่ใช่รูปแบบที่คาดไว้ ลองใหม่อีกครั้ง'
      else if (err.code && err.code.startsWith('API_')) msg = '⚠️ เชื่อมต่อ AI ไม่สำเร็จ (' + err.code + ')'
      if (status) status.innerHTML = '<span style="color:var(--danger)">' + msg + '</span>'
      else showToast(msg, 'error')
    }
  }

  // ── เปิด modal รถ พร้อมปุ่ม ตรวจ/แก้ไข ────────────────────────────────────────
  function fmtVal(x) { return typeof x === 'number' && x >= 10000 ? x.toLocaleString('th-TH') : Array.isArray(x) ? x.join(', ') : (x === undefined || x === null || x === '' ? '-' : String(x)) }
  function errMsg(err) {
    if (err.code === 'NOT_ENABLED') return '🔑 ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้งาน AI'
    if (err.code === 'NOT_FOUND') return '🔍 ไม่พบข้อมูลรถรุ่นนี้'
    if (err.code === 'PARSE') return '⚠️ AI ตอบไม่ครบ/ไม่ใช่รูปแบบที่คาดไว้ ลองใหม่อีกครั้ง'
    if (err.code && err.code.indexOf('API_') === 0) return '⚠️ เชื่อมต่อ AI ไม่สำเร็จ (' + err.code + ')'
    return '❌ ไม่สำเร็จ: ' + (err.message || '')
  }

  function openVehicleModal(v) {
    document.querySelectorAll('.modal-overlay').forEach(m => m.remove()) // กัน id ซ้ำจาก modal ค้าง
    const { title, body } = buildModal(v)
    const note = v._verifiedBy
      ? '<span style="font-size:0.66rem;color:var(--success);padding:6px 4px">✅ ยืนยันโดย ' + (v._verifiedBy === 'AI' ? 'AI' : 'แอดมิน') + ' · ' + v._verifiedAt + '</span>'
      : ''
    const actions = '<div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;align-items:center">' +
      '<button class="btn btn-sm btn-primary" id="vh-ai-verify">🤖 ตรวจ/อัปเดตด้วย AI</button>' +
      '<button class="btn btn-sm btn-secondary" id="vh-admin-edit">✏️ แก้ไข (แอดมิน)</button>' +
      (canManageCatalog ? '<button class="btn btn-sm btn-danger" id="vh-delete">🗑 ลบรุ่นนี้</button>' : '') +
      (v._verifiedBy ? '<button class="btn btn-sm btn-secondary" id="vh-reset">↩️ คืนค่าเดิม</button>' : '') +
      note + '</div>' +
      '<div id="vh-status" style="margin-bottom:10px;font-size:0.76rem"></div>'
    openModal({ title, size: 'lg', body: actions + body, confirmText: 'ปิด', onConfirm: () => {} })
    setTimeout(() => {
      document.getElementById('vh-ai-verify')?.addEventListener('click', () => runAiVerify(v))
      document.getElementById('vh-admin-edit')?.addEventListener('click', () => openAdminEdit(v))
      document.getElementById('vh-delete')?.addEventListener('click', async () => {
        if (!canManageCatalog) { showToast('เฉพาะ Owner/Admin เท่านั้นที่ลบรุ่นรถได้', 'warning'); return }
        const ok = await confirmDialog({ title: '🗑 ลบรุ่นรถ', message: 'ยืนยันลบ "' + v.brand + ' ' + v.model + ' ' + v.variant + '" ออกจากฐานข้อมูล?', confirmText: 'ลบ', danger: true })
        if (!ok) return
        try {
          await deleteVehicle(v.id); refreshWV()
          showToast('🗑 ลบ ' + v.brand + ' ' + v.model + ' แล้ว', 'warning')
          document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
          if (container.__routerGen !== myGen) return
          render()
        } catch (e) { showToast('ลบไม่สำเร็จ', 'error') }
      })
      document.getElementById('vh-reset')?.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: '↩️ คืนค่าเดิม', message: 'ยืนยันคืนค่าข้อมูลเดิมของ "' + v.brand + ' ' + v.model + ' ' + v.variant + '"? การแก้ไข/ยืนยันข้อมูลที่บันทึกไว้จะถูกล้างทิ้ง', confirmText: 'คืนค่าเดิม', danger: true })
        if (!ok) return
        try {
          await clearOverride(v.id); refreshWV(); showToast('↩️ คืนค่าข้อมูลเดิมแล้ว', 'warning')
          document.querySelector('.modal-close')?.click(); render()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      })
    }, 50)
  }

  async function runAiVerify(v) {
    const status = document.getElementById('vh-status')
    if (status) status.innerHTML = '⏳ กำลังตรวจสอบกับข้อมูลล่าสุดด้วย AI...'
    try {
      const result = await aiVerifyVehicle(v)
      if (container.__routerGen !== myGen) return
      const { safe, review } = splitAiChanges(v, result)
      const changes = [...Object.keys(safe).map(field => ({ field, old: v[field], now: safe[field], reason: 'ของเดิมว่าง' })), ...review]
      if (!changes.length) { if (status) status.innerHTML = '<span style="color:var(--success)">✅ AI ตรวจแล้ว ไม่พบจุดที่ควรแก้</span>'; return }
      if (status) status.innerHTML = ''
      openAiReview([{ v, changes }])
    } catch (err) { if (status) status.innerHTML = '<span style="color:var(--danger)">' + errMsg(err) + '</span>' }
  }

  // (v1.0.3302) ราคา/สเปกที่ AI เห็นต่างจากของเดิม — ติ๊กเฉพาะจุดที่ตรวจกับโบรชัวร์แล้ว
  function openAiReview(groups) {
    const items = groups.flatMap(g => g.changes.map(c => ({ ...c, v: g.v })))
    openModal({
      title: '🤖 AI เห็นต่าง ' + items.length + ' จุด', size: 'lg', confirmText: '✅ ใช้เฉพาะที่ติ๊ก',
      body: '<div style="font-size:0.78rem;color:var(--warning);margin-bottom:10px">⚠️ AI อาจผิดได้ เทียบกับโบรชัวร์หรือเว็บผู้ผลิตก่อนติ๊ก</div>' +
        items.map((c, i) => (i && items[i - 1].v === c.v ? '' : '<div style="font-weight:700;font-size:0.8rem;margin:12px 0 4px">' + __escA([c.v.brand, c.v.model, c.v.variant].filter(Boolean).join(' ')) + '</div>') +
          '<label style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--border-subtle);cursor:pointer;min-height:44px"><input type="checkbox" class="ai-pick" data-i="' + i + '" style="margin-top:4px;width:18px;height:18px;flex:none">' +
          '<span style="min-width:0;overflow-wrap:anywhere;font-size:0.76rem"><strong>' + __escA(AI_FIELD_TH[c.field] || c.field) + '</strong><br><span style="color:var(--text-muted)">' + __escA(fmtVal(c.old)) + '</span> → <span style="color:var(--success);font-weight:600">' + __escA(fmtVal(c.now)) + '</span>' +
          (c.reason ? '<br><span style="font-size:0.68rem;color:var(--text-muted)">' + __escA(c.reason) + '</span>' : '') + '</span></label>').join(''),
      onConfirm: async () => {
        const picked = [...document.querySelectorAll('.ai-pick:checked')].map(x => items[Number(x.dataset.i)])
        if (!picked.length) { showToast('ยังไม่ได้ติ๊กจุดไหน', 'warning'); return false }
        const by = new Map()
        for (const c of picked) { if (!by.has(c.v.id)) by.set(c.v.id, {}); by.get(c.v.id)[c.field] = c.now }
        try {
          for (const [id, fields] of by) { const was = items.find(c => c.v.id === id).v; await saveOverride(id, fields, 'AI'); if (Number(fields.price) > 0) await logCarPrice(was, Number(fields.price), 'ปรับตามที่ AI ตรวจ') }
          refreshWV(); showToast('✅ อัปเดต ' + picked.length + ' จุดแล้ว', 'success'); render()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      },
    })
  }

  function openAdminEdit(v, isNew) {
    const f = (label, key, val) => '<div style="margin-bottom:8px"><label style="font-size:0.64rem;color:var(--text-muted);display:block;margin-bottom:2px">' + label + '</label>' +
      '<input class="ae-in" data-k="' + key + '" value="' + String(val === undefined || val === null ? '' : val).replace(/"/g, '&quot;') + '" style="width:100%;padding:6px 8px;border:1px solid var(--border);border-radius:6px;background:var(--surface-2);color:var(--text);font-size:0.74rem"></div>'
    const fa = (label, key, arr) => f(label + ' (คั่นด้วย ,)', key, (arr || []).join(', '))
    const opts = (list, cur) => keepOpt(cur, list) + list.map(o => '<option value="' + o + '"' + (o === cur ? ' selected' : '') + '>' + o + '</option>').join('')
    const sel = (label, key, list, val) => '<div style="margin-bottom:8px"><label style="font-size:0.64rem;color:var(--text-muted);display:block;margin-bottom:2px">' + label + '</label>' +
      '<select class="ae-in" data-k="' + key + '" style="width:100%;padding:6px 8px;border:1px solid var(--border);border-radius:6px;background:var(--surface-2);color:var(--text);font-size:0.74rem">' + opts(list, val) + '</select></div>'
    const idBlock = isNew
      ? '<div style="background:var(--surface-2);padding:8px 10px;border-radius:6px;margin-bottom:10px">' +
          '<div style="font-size:0.66rem;color:var(--warning);margin-bottom:6px">➕ เพิ่มรถรุ่นใหม่ — กรอกข้อมูลระบุตัวรถ</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 10px">' +
            f('ยี่ห้อ *', 'brand', v.brand) + f('รุ่น *', 'model', v.model) +
            f('รุ่นย่อย *', 'variant', v.variant) + f('ประเภท (Sedan/SUV/Pickup..)', 'type', v.type) +
            sel('เชื้อเพลิง', 'fuel', ['BEV', 'PHEV', 'Hybrid', 'Petrol', 'Diesel'], v.fuel) +
            sel('รูปทรง', 'bodyType', ['sedan', 'suv', 'pickup', 'mpv', 'hatchback', 'roadster'], v.bodyType) +
          '</div></div>'
      : ''
    const body = '<div style="font-size:0.78rem;max-height:62vh;overflow:auto;padding-right:4px">' +
      idBlock +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 10px">' +
        f('ราคา (บาท)', 'price', v.price) + f('ราคาต่ำสุด', 'priceMin', v.priceMin) +
        f('ราคาสูงสุด', 'priceMax', v.priceMax) + f('ปี', 'year', v.year) +
        f('เครื่องยนต์/มอเตอร์', 'engine', v.engine) + f('แรงม้า (hp)', 'power', v.power) +
        f('แรงบิด (Nm)', 'torque', v.torque) + f('เกียร์', 'transmission', v.transmission) +
        f('ขับเคลื่อน', 'drivetrain', v.drivetrain) + f('แบตเตอรี่', 'battery', v.battery) +
        f('ระยะทาง (km)', 'range', v.range) + f('ที่นั่ง', 'seats', v.seats) +
        f('ชาร์จ AC (kW)', 'chargeAC', v.chargeAC) + f('ชาร์จ DC (kW)', 'chargeDC', v.chargeDC) +
        f('ความจุท้าย (L)', 'bootSpace', v.bootSpace) + f('Frunk (L)', 'frunk', v.frunk) +
        f('ถุงลม', 'airbags', v.airbags) + f('ระยะต่ำสุด (mm)', 'groundClearance', v.groundClearance) +
      '</div>' +
      f('เวลาชาร์จเร็ว', 'chargeTime', v.chargeTime) +
      f('NCAP', 'ncap', v.ncap) + f('ECO Sticker', 'ecoSticker', v.ecoSticker) +
      f('การรับประกัน', 'warranty', v.warranty) + f('ผู้นำเข้า/ประกอบ', 'importer', v.importer) +
      fa('สีภายนอก', 'colors', v.colors) + fa('สีภายใน', 'interiorColors', v.interiorColors) +
      fa('ระบบความปลอดภัย', 'safety', v.safety) + fa('ระบบขับขี่อัจฉริยะ ADAS', 'adas', v.adas) +
      fa('จุดแข็ง', 'strengths', v.strengths) + fa('จุดอ่อน', 'weaknesses', v.weaknesses) +
      fa('ข้อดี', 'pros', v.pros) + fa('ข้อเสีย', 'cons', v.cons) +
      '</div>'
    openModal({
      title: (isNew ? '➕ เพิ่มรถรุ่นใหม่ (แอดมิน)' : '✏️ แก้ไขข้อมูล (แอดมิน) — ' + __escA(v.brand + ' ' + v.model)),
      size: 'lg', body, confirmText: (isNew ? '➕ เพิ่มรถ' : '💾 บันทึก'),
      onConfirm: async () => {
        const numKeys = ['price', 'priceMin', 'priceMax', 'year', 'power', 'torque', 'range', 'seats', 'chargeAC', 'chargeDC', 'bootSpace', 'frunk', 'airbags', 'groundClearance']
        const arrKeys = ['colors', 'interiorColors', 'safety', 'adas', 'strengths', 'weaknesses', 'pros', 'cons']
        const fields = {}
        document.querySelectorAll('.ae-in').forEach(inp => {
          const k = inp.dataset.k; let val = inp.value
          if (numKeys.indexOf(k) >= 0) val = parseFloat(val) || 0
          else if (arrKeys.indexOf(k) >= 0) val = val.split(',').map(s => s.trim()).filter(Boolean)
          fields[k] = val
        })
        try {
          if (isNew) {
            if (!fields.brand || !fields.model) { showToast('⚠️ กรุณากรอกยี่ห้อและรุ่น', 'warning'); return false }
            const nv = Object.assign(blankVehicle(), v, fields)
            if (!fields.priceMin) nv.priceMin = nv.price
            if (!fields.priceMax) nv.priceMax = nv.price
            await saveAddition(nv); refreshWV()
            showToast('➕ เพิ่ม ' + nv.brand + ' ' + nv.model + ' แล้ว', 'success')
          } else {
            await saveOverride(v.id, fields, 'admin'); if (fields.price > 0) await logCarPrice(v, fields.price); refreshWV()
            showToast('💾 บันทึกข้อมูล (แอดมิน) แล้ว', 'success')
          }
          render()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      },
    })
  }

  // ── Batch: ให้ AI ตรวจ+เติมข้อมูลทุกคันที่กรองอยู่ ทีละคัน (แก้/เติมแบบ per-variant) ──
  let batchRunning = false
  function runBatchVerify() {
    if (!canManageCatalog) { showToast('เฉพาะ Owner/Admin เท่านั้นที่ใช้ฟังก์ชันนี้ได้', 'warning'); return }
    if (batchRunning) return
    if (!isAiEnabled()) { showToast('🔑 ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้งาน AI', 'warning'); return }
    const list = getFiltered()
    const scopeLabel = filter.brand || (filter.fuel ? (FUEL_LABELS[filter.fuel] || filter.fuel) : 'ทั้งหมด')
    const body = '<div style="font-size:0.82rem">' +
      '<div style="margin-bottom:10px">จะให้ AI ตรวจสอบและเติมข้อมูล (จุดแข็ง/อ่อน, ข้อดี/เสีย, NCAP, ADAS, สเปก) ' +
      '<strong>' + list.length + ' คัน</strong> (ขอบเขต: ' + scopeLabel + ') แบบรายรุ่นย่อย — ราคาและสเปกที่ AI เห็นต่างจะให้คุณเลือกก่อนบันทึก' +
      '<br><span style="font-size:0.7rem;color:var(--text-muted)">⚠️ ใช้เวลาพอสมควร (เรียก AI ทีละคัน) และใช้โควต้า API · กรองยี่ห้อก่อนเพื่อทำเป็นชุดย่อยได้</span></div>' +
      '<div id="batch-progress" style="font-size:0.8rem;font-weight:600"></div>' +
      '<div id="batch-log" style="margin-top:8px;max-height:200px;overflow:auto;font-size:0.68rem;color:var(--text-muted)"></div>' +
    '</div>'
    openModal({
      title: '✨ ตรวจทั้งหมดด้วย AI (' + list.length + ' คัน)', size: 'md', body,
      confirmText: '▶ เริ่มตรวจ',
      onConfirm: () => { doBatch(list); return false },
    })
  }

  async function doBatch(list) {
    batchRunning = true
    const prog = document.getElementById('batch-progress')
    const log = document.getElementById('batch-log')
    let ok = 0, changed = 0, fail = 0
    const waiting = []
    for (let i = 0; i < list.length; i++) {
      const v = list[i]
      if (prog) prog.innerHTML = '⏳ กำลังตรวจ ' + (i + 1) + '/' + list.length + ' — ' + v.brand + ' ' + v.model + ' ' + v.variant
      try {
        const result = await aiVerifyVehicle(v)
        const { safe, review } = splitAiChanges(v, result)
        if (Object.keys(safe).length) { await saveOverride(v.id, safe, 'AI'); changed++ }
        if (review.length) waiting.push({ v, changes: review })
        ok++
        if (log) log.innerHTML = '✅ ' + v.brand + ' ' + v.model + ' ' + v.variant + ' (' + (review.length ? 'รอคุณดู ' + review.length + ' จุด' : 'ไม่มีจุดต้องแก้') + ')<br>' + log.innerHTML
      } catch (err) {
        fail++
        if (err.code === 'NOT_ENABLED') { if (prog) prog.innerHTML = '🔑 ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้งาน AI — หยุด'; break }
        if (log) log.innerHTML = '⚠️ ' + v.brand + ' ' + v.model + ' — ' + errMsg(err) + '<br>' + log.innerHTML
      }
    }
    refreshWV()
    if (container.__routerGen !== myGen) { batchRunning = false; return }
    if (prog) prog.innerHTML = '🎉 เสร็จ! ตรวจ ' + ok + ' คัน · เติมข้อดีข้อเสียให้ ' + changed + ' คัน · รอคุณดู ' + waiting.length + ' คัน · ผิดพลาด ' + fail
    showToast('✨ AI ตรวจเสร็จ ' + ok + ' คัน', 'success')
    batchRunning = false
    render()
    if (waiting.length) openAiReview(waiting)
  }

  // ── จัดการข้อมูล: Export / Import / กู้คืน / ล้าง ───────────────────────────────
  function openDataManager() {
    const adds = loadAdditions().length, dels = loadDeletions().length, ovs = Object.keys(loadOverrides()).length
    const body = '<div style="font-size:0.82rem">' +
      '<div style="background:var(--surface-2);padding:10px 12px;border-radius:8px;margin-bottom:12px;font-size:0.74rem">' +
        '📊 การเปลี่ยนแปลงที่บันทึกไว้: เพิ่ม <strong>' + adds + '</strong> คัน · ลบ/ซ่อน <strong>' + dels + '</strong> คัน · แก้ไข <strong>' + ovs + '</strong> คัน' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:8px">' +
        '<button class="btn btn-primary" id="dm-export">⬇️ Export สำรองข้อมูล (.json)</button>' +
        '<button class="btn btn-secondary" id="dm-import">⬆️ Import นำเข้าข้อมูล (.json)</button>' +
        '<input type="file" id="dm-file" accept="application/json,.json" style="display:none">' +
        (dels > 0 ? '<button class="btn btn-secondary" id="dm-restore">↩️ กู้คืนรถที่ลบ (' + dels + ' คัน)</button>' : '') +
        '<button class="btn btn-danger" id="dm-reset">🗑 ล้างการแก้ไขทั้งหมด (กลับค่าเริ่มต้น)</button>' +
      '</div>' +
      '<div style="font-size:0.64rem;color:var(--text-muted);margin-top:10px">ไฟล์สำรองเก็บเฉพาะส่วนที่คุณ เพิ่ม/แก้/ลบ — นำไปใช้ย้ายเครื่องหรือกู้คืนได้</div>' +
      '<div id="dm-status" style="margin-top:8px;font-size:0.74rem"></div>' +
    '</div>'
    openModal({ title: '💾 จัดการข้อมูล (สำรอง / กู้คืน)', size: 'md', body, confirmText: 'ปิด', onConfirm: () => {} })
    setTimeout(() => {
      document.getElementById('dm-export')?.addEventListener('click', () => {
        // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
        // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
        downloadJSON('lamom-vehicles-' + todayBangkok() + '.json', exportUserData())
        const s = document.getElementById('dm-status'); if (s) s.innerHTML = '<span style="color:var(--success)">✅ ดาวน์โหลดไฟล์สำรองแล้ว</span>'
      })
      document.getElementById('dm-import')?.addEventListener('click', () => document.getElementById('dm-file')?.click())
      document.getElementById('dm-file')?.addEventListener('change', e => {
        const file = e.target.files && e.target.files[0]; if (!file) return
        const reader = new FileReader()
        reader.onload = async () => {
          try {
            await importUserData(JSON.parse(reader.result)); refreshWV()
            showToast('⬆️ นำเข้าข้อมูลสำเร็จ', 'success')
            document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); render()
          } catch (err) {
            const s = document.getElementById('dm-status'); if (s) s.innerHTML = '<span style="color:var(--danger)">❌ ไฟล์ไม่ถูกต้อง (ต้องเป็น .json ที่ export จากระบบนี้)</span>'
          }
        }
        reader.readAsText(file)
      })
      document.getElementById('dm-restore')?.addEventListener('click', async () => {
        try {
          await restoreDeleted(); refreshWV(); showToast('↩️ กู้คืนรถที่ลบแล้ว', 'success')
          document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); render()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      })
      document.getElementById('dm-reset')?.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: '🗑 ล้างการแก้ไขทั้งหมด', message: 'ลบข้อมูลที่ เพิ่ม/แก้/ลบ ทั้งหมด กลับสู่ค่าเริ่มต้นของระบบ?', confirmText: 'ล้างทั้งหมด', danger: true })
        if (!ok) return
        try {
          await resetUserData(); refreshWV(); showToast('🗑 ล้างการแก้ไขทั้งหมดแล้ว', 'warning')
          document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); render()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      })
    }, 50)
  }

  render()
}
