/**
 * ถามตอบฝึกงานขาย
 * Route: /training/bot
 * (v1.0.3277) เรื่องรถตอบจากข้อมูลรุ่นที่ร้านขายจริง · ถามเองได้ ส่งต่อให้ LAMI
 * เดิมเป็นคำตอบตายตัว 7 ข้อ ยกรุ่นที่ร้านไม่ได้ขาย และเก็บแชตรวมกันทั้งร้าน
 */
import { getVehicles } from '../../data/vehicleDatabase.js'
import { navigate } from '../../core/router.js'
import { escHtml } from '../../utils/escape.js'
import { productQA, objectionQA, SKILL_QA } from '../../utils/trainingFacts.js'

const TOPICS = [
  { id: 'product', label: 'รู้จักรถ', icon: '🚗' },
  { id: 'objection', label: 'ตอบข้อโต้แย้ง', icon: '🛡️' },
  { id: 'sales', label: 'เทคนิคขาย', icon: '💼' },
  { id: 'finance', label: 'ไฟแนนซ์', icon: '💳' },
  { id: 'crm', label: 'ตามลูกค้า', icon: '👤' },
  { id: 'service', label: 'ศูนย์บริการ', icon: '🔧' },
]

export default async function TrainingBotPage(container) {
  const vehicles = getVehicles()
  const bank = { ...SKILL_QA, product: productQA(vehicles), objection: objectionQA(vehicles).map(o => ({ q: `ลูกค้าบอกว่า "${o.obj}"`, a: o.response })) }
  let topic = 'product', open = 0

  function render() {
    const list = bank[topic] || []
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div>
          <div class="page-title">🎓 ถามตอบฝึกงานขาย</div>
          <div class="page-subtitle">เรื่องรถดึงจากข้อมูลรุ่นที่ร้านขาย เปลี่ยนตามฐานข้อมูลเอง</div>
        </div></div></section>
        <form id="tb-ask" class="card" style="padding:12px;margin-bottom:14px;display:flex;gap:8px">
          <input class="input" id="tb-q" placeholder="ถามอะไรก็ได้ เช่น S05 กับ AION V ต่างกันยังไง" aria-label="คำถาม" style="flex:1;min-width:0">
          <button class="btn btn-primary" type="submit">🤖 ถาม LAMI</button>
        </form>
        <div style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap">${TOPICS.map(t => `<button class="btn btn-sm ${topic === t.id ? 'btn-primary' : 'btn-secondary'} tb-topic" data-t="${t.id}">${t.icon} ${t.label}</button>`).join('')}</div>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.map((x, i) => `<div class="card" style="padding:0;overflow:hidden">
            <button class="tb-q" data-i="${i}" aria-expanded="${open === i}" style="width:100%;text-align:left;padding:14px 16px;background:none;border:0;color:var(--text);font:inherit;font-weight:700;cursor:pointer;display:flex;justify-content:space-between;gap:10px"><span>${escHtml(x.q)}</span><span aria-hidden="true">${open === i ? '▴' : '▾'}</span></button>
            ${open === i ? `<div style="padding:0 16px 14px;white-space:pre-wrap;line-height:1.7;font-size:0.88rem;color:var(--text-secondary)">${escHtml(x.a)}</div>` : ''}
          </div>`).join('') || '<div class="card" style="padding:24px;text-align:center;color:var(--text-muted)">ยังไม่มีรุ่นรถของร้านในฐานข้อมูล เพิ่มได้ที่หน้าฐานข้อมูลรถ</div>'}
        </div>
      </div>`
    container.querySelectorAll('.tb-topic').forEach(b => b.addEventListener('click', () => { topic = b.dataset.t; open = 0; render() }))
    container.querySelectorAll('.tb-q').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.i; open = open === i ? -1 : i; render(); container.querySelector(`.tb-q[data-i="${i}"]`)?.focus() }))
    container.querySelector('#tb-ask').addEventListener('submit', e => {
      e.preventDefault()
      const q = container.querySelector('#tb-q').value.trim(); if (!q) return
      import('../../utils/lamiPanel.js').then(m => { m.closeLamiPanel(); m.openLamiPanel({ navigate })?.ask(q) })
    })
  }
  render()
}
