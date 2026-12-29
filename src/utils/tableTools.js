// tableTools — เพิ่มการ "จัดเรียง + กรอง" แบบ Excel ให้ตาราง <table> ทุกตัวอัตโนมัติทั้งระบบ
// ใช้ MutationObserver ตรวจจับตารางที่เพิ่งถูก render แล้วเสริมให้เลย (ไม่ต้องแก้ทุกหน้า)
// ข้ามตารางที่ใส่ data-no-enhance="1" หรือไม่มี thead/tbody หรือแถวน้อยเกินไป

import { autoCards } from './autoCards.js'
const TH_MON = { 'ม.ค.': 1, 'ก.พ.': 2, 'มี.ค.': 3, 'เม.ย.': 4, 'พ.ค.': 5, 'มิ.ย.': 6, 'ก.ค.': 7, 'ส.ค.': 8, 'ก.ย.': 9, 'ต.ค.': 10, 'พ.ย.': 11, 'ธ.ค.': 12 }

function thaiDateKey(s) {
  // (v1.0.1029) DD/MM/YYYY (+ เวลา HH:MM) — รูปแบบวันที่หลักของโปรแกรม
  const n = String(s).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/)
  if (n) { const y = +n[3] > 2400 ? +n[3] - 543 : +n[3]; return (y * 10000 + +n[2] * 100 + +n[1]) * 10000 + (n[4] ? +n[4] * 100 + +n[5] : 0) }
  const m = String(s).trim().match(/^(\d{1,2})\s+([ก-๙.]+)\s+(\d{4})$/)
  if (!m) return null
  const mon = TH_MON[m[2]]
  if (!mon) return null
  return ((Number(m[3]) - 543) * 10000 + mon * 100 + Number(m[1])) * 10000
}

function numKey(s) {
  const cleaned = String(s).replace(/[฿,%\s]/g, '').replace(/[^\d.\-]/g, '')
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null
  const n = Number(cleaned)
  return isNaN(n) ? null : n
}

function sortKey(text) {
  const d = thaiDateKey(text)
  if (d != null) return { n: d }
  const n = numKey(text)
  if (n != null) return { n }
  return { s: String(text).trim().toLowerCase() }
}

function cellText(tr, ci) {
  const c = tr.children[ci]
  return c ? c.textContent : ''
}

let styleInjected = false
function injectStyle() {
  if (styleInjected) return
  styleInjected = true
  const st = document.createElement('style')
  st.textContent =
    '.tt-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}' +
    '.tt-search{position:relative;display:flex;align-items:center}' +
    // font-size ของ input ต้องเป็น 16px จริง (ไม่ใช่ rem — root html font-size ของระบบนี้คือ 15px) เสมอ กัน
    // iOS Safari ซูมทั้งหน้าจออัตโนมัติทุกครั้งที่แตะช่องพิมพ์ (เดิม 0.78rem/0.7rem ต่ำกว่าเกณฑ์ — พิมพ์
    // ค้นหา/กรองในตารางแล้วหน้าจอกระตุกซูมเข้าเองบนมือถือ)
    '.tt-search input{padding:4px 8px 4px 26px;border:1px solid var(--border);border-radius:6px;background:var(--surface);color:var(--text);font-size:16px;width:200px;max-width:60vw;font-family:var(--font-main)}' +
    '.tt-search span{position:absolute;left:8px;color:var(--text-muted);font-size:0.78rem;pointer-events:none}' +
    // เดิมปุ่ม "ตัวกรองคอลัมน์" (มีอยู่แล้วในทุกตาราง กรองได้ทีละหลายคอลัมน์พร้อมกัน) ใช้สีเดียวกับพื้นหลัง
    // เรียบๆ เหมือนปุ่มตกแต่ง ไม่มีใครสังเกตว่าเป็นฟีเจอร์กรองข้อมูลที่ใช้งานได้จริง — เน้นด้วยกรอบสีธีมให้
    // ชัดว่าเป็นปุ่มฟังก์ชัน + ขยาย touch target ให้กดง่ายขึ้นบนมือถือ
    '.tt-btn{font-size:0.74rem;padding:6px 12px;border:1px solid var(--primary);border-radius:6px;background:var(--surface);color:var(--primary);cursor:pointer;font-family:var(--font-main);font-weight:600}' +
    '.tt-btn.on{background:var(--primary);color:#fff;border-color:var(--primary)}' +
    '.tt-info{font-size:0.72rem;color:var(--warning)}' +
    '.tt-th-sortable{cursor:pointer;user-select:none}' +
    '.tt-arrow{color:var(--primary);margin-left:3px;font-size:0.85em}' +
    '.tt-filter-row input{width:100%;box-sizing:border-box;border:1px solid var(--border);border-radius:4px;font-size:16px;padding:2px 5px;background:var(--surface);color:var(--text);font-family:var(--font-main)}'
  document.head.appendChild(st)
}

export const TOOLBAR_MIN_ROWS = 8
export function enhanceTable(table) {
  if (!table || table.dataset.ttEnhanced || table.dataset.noEnhance === '1') return
  if (table.id === 'ss-table') return  // SmartSheet มี sort/filter ของตัวเองแล้ว
  const thead = table.querySelector(':scope > thead')
  const tbody = table.querySelector(':scope > tbody')
  if (!thead || !tbody) return
  const headerRows = [...thead.querySelectorAll(':scope > tr')]
  const headerRow = headerRows[headerRows.length - 1]
  if (!headerRow) return
  const ths = [...headerRow.children]
  const bodyRows = [...tbody.querySelectorAll(':scope > tr')]
  if (ths.length < 2 || bodyRows.length < 2) return  // เล็กเกินไป ไม่ต้องเสริม

  injectStyle()
  table.dataset.ttEnhanced = '1'

  // ข้อความสั้น (วันที่ ยอดเงิน ชื่อเซลส์ รุ่นรถ) ห้ามตัดขึ้นบรรทัดใหม่ — บนจอแคบคอลัมน์ถูกบีบจน "21 ต.ค. 2569" เหลือ
  // บรรทัดละคำ อ่านยาก ให้ตารางกว้างขึ้นแล้วเลื่อนข้างในกรอบแทน (ข้อความยาวยังตัดบรรทัดได้ตามปกติ)
  keepShortCellsOnOneLine(ths, bodyRows)

  // เก็บลำดับเดิมไว้ (สำหรับ reset dir=0)
  bodyRows.forEach((tr, i) => { tr.dataset.ttIdx = i })

  const state = { ci: -1, dir: 0, q: '', colFilters: {}, showFilter: false }

  // ── หัวคอลัมน์ = ปุ่มจัดเรียง ──
  ths.forEach((th, ci) => {
    if (th.dataset.noSort === '1') return
    th.classList.add('tt-th-sortable')
    if (!th.title) th.title = 'คลิกเพื่อจัดเรียง'
    const arrow = document.createElement('span')
    arrow.className = 'tt-arrow'
    arrow.dataset.ci = ci
    th.appendChild(arrow)
    th.addEventListener('click', ev => {
      if (ev.target.closest('input')) return
      if (state.ci !== ci) { state.ci = ci; state.dir = 1 }
      else state.dir = state.dir === 1 ? -1 : state.dir === -1 ? 0 : 1
      applySort(); updateArrows()
    })
  })

  function updateArrows() {
    thead.querySelectorAll('.tt-arrow').forEach(a => {
      a.textContent = (Number(a.dataset.ci) === state.ci) ? (state.dir === 1 ? '▲' : state.dir === -1 ? '▼' : '') : ''
    })
  }

  function applySort() {
    const rows = [...tbody.querySelectorAll(':scope > tr')]
    if (state.dir === 0) {
      rows.sort((a, b) => Number(a.dataset.ttIdx) - Number(b.dataset.ttIdx))
    } else {
      rows.sort((a, b) => {
        const ka = sortKey(cellText(a, state.ci)), kb = sortKey(cellText(b, state.ci))
        let r
        if (ka.n != null && kb.n != null) r = ka.n - kb.n
        else if (ka.n != null) r = -1
        else if (kb.n != null) r = 1
        else r = (ka.s < kb.s ? -1 : ka.s > kb.s ? 1 : 0)
        return r * state.dir
      })
    }
    rows.forEach(r => tbody.appendChild(r))
  }

  // ── แถวกรองต่อคอลัมน์ (ซ่อนไว้ก่อน) ──
  const filterRow = document.createElement('tr')
  filterRow.className = 'tt-filter-row'
  filterRow.style.display = 'none'
  ths.forEach((th, ci) => {
    const fth = document.createElement('th')
    fth.style.cssText = 'padding:2px 3px;background:var(--surface-2)'
    if (th.dataset.noFilter !== '1') {
      const inp = document.createElement('input')
      inp.placeholder = 'กรอง...'
      inp.dataset.ci = ci
      inp.addEventListener('click', e => e.stopPropagation())
      inp.addEventListener('input', () => { state.colFilters[ci] = inp.value.trim().toLowerCase(); applyFilter() })
      fth.appendChild(inp)
    }
    filterRow.appendChild(fth)
  })
  thead.appendChild(filterRow)

  function applyFilter() {
    const q = state.q
    const cf = Object.entries(state.colFilters).filter(([, v]) => v)
    let shown = 0
    const rows = [...tbody.querySelectorAll(':scope > tr')]
    rows.forEach(tr => {
      const txt = tr.textContent.toLowerCase()
      let ok = !q || txt.includes(q)
      if (ok && cf.length) ok = cf.every(([ci, v]) => cellText(tr, Number(ci)).toLowerCase().includes(v))
      tr.style.display = ok ? '' : 'none'
      if (ok) shown++
    })
    if (info) info.textContent = (shown !== rows.length) ? ('แสดง ' + shown + '/' + rows.length) : ''
  }

  // ── แถบเครื่องมือ (ค้นหา + ปุ่มกรอง) วางก่อนตาราง ──
  const toolbar = document.createElement('div')
  toolbar.className = 'tt-toolbar'
  // หน้าที่มีช่องค้นหาของตัวเองอยู่แล้ว (ลูกค้า/ใบจอง/สต็อก ฯลฯ) ไม่ต้องมีช่อง "ค้นหาในตาราง" ซ้ำอีกช่อง — เหลือแค่ปุ่มกรองคอลัมน์
  const ownSearch = pageHasOwnSearch(table)
  toolbar.innerHTML =
    (ownSearch ? '' : '<div class="tt-search"><span>🔍</span><input type="text" placeholder="ค้นหาในตาราง..."></div>') +
    '<button class="tt-btn" type="button">🔽 ตัวกรองคอลัมน์</button>' +
    '<span class="tt-info"></span>'
  const searchInput = toolbar.querySelector('input')
  const filterBtn = toolbar.querySelector('.tt-btn')
  const info = toolbar.querySelector('.tt-info')

  searchInput?.addEventListener('input', () => { state.q = searchInput.value.trim().toLowerCase(); applyFilter() })
  filterBtn.addEventListener('click', () => {
    state.showFilter = !state.showFilter
    filterRow.style.display = state.showFilter ? '' : 'none'
    filterBtn.classList.toggle('on', state.showFilter)
    if (!state.showFilter) {
      state.colFilters = {}
      filterRow.querySelectorAll('input').forEach(i => i.value = '')
      applyFilter()
    }
  })

  // วาง toolbar เหนือตาราง (รองรับทั้งใน .table-wrap และ table เดี่ยว) — ตารางไม่กี่แถว (เช่น รายได้ 3 เซลส์)
  // เห็นครบอยู่แล้ว ช่องค้นหา/ปุ่มกรองเป็นแค่สิ่งรกตา จึงไม่ใส่ (หัวคอลัมน์ยังกดเรียงได้เหมือนเดิม)
  const host = table.parentElement
  if (host && bodyRows.length >= TOOLBAR_MIN_ROWS && !isReadTable(ths[0]?.textContent, bodyRows.length)) host.insertBefore(toolbar, table)
}

// (v1.0.3392) ตาราง 12 เดือน และตารางเทียบ (แถว = ตัวชี้วัด) อ่านทั้งตารางอยู่แล้ว ไม่มีอะไรให้ค้น
export const isReadTable = (head, rows) => rows <= 20 && /^(?:เดือน|ตัวชี้วัด|รายการเทียบ)$/.test(String(head || '').replace(/[^\u0E00-\u0E7F]/g, ''))

export const SHORT_CELL_MAX = 18
export function isShortCellText(t) {
  const s = String(t || '').replace(/\s+/g, ' ').trim()
  return s.length > 0 && s.length <= SHORT_CELL_MAX
}
function keepShortCellsOnOneLine(ths, rows) {
  ths.forEach(th => { if (!th.style.whiteSpace && isShortCellText(th.textContent)) th.style.whiteSpace = 'nowrap' })
  rows.forEach(tr => [...tr.children].forEach(td => {
    if (td.style.whiteSpace) return
    // ช่องที่มีหลายบรรทัด (ชื่อ + ตำแหน่ง ฯลฯ) — แต่ละบรรทัดสั้นๆ ไม่หักกลางคำ แต่ยังขึ้นบรรทัดใหม่ระหว่างบรรทัดได้
    if (td.querySelector('div,p,br,ul,table')) {
      if (td.querySelector('table,ul,input,select,textarea,button')) return
      td.querySelectorAll('div,p,span').forEach(el => {
        if (!el.children.length && !el.style.whiteSpace && isShortCellText(el.textContent)) el.style.whiteSpace = 'nowrap'
      })
      return
    }
    if (isShortCellText(td.textContent)) td.style.whiteSpace = 'nowrap'
  }))
}

// ช่องค้นหาที่หน้าทำเอง = input ค้นหาในหน้าเดียวกัน (ไม่นับช่องของ tableTools เอง และไม่นับในตารางอื่น/หัวตาราง)
export function pageHasOwnSearch(table) {
  const scope = table.closest('.modal, .modal-overlay, .page-content, main') || table.parentElement
  if (!scope) return false
  return [...scope.querySelectorAll('input')].some(i => {
    if (i.closest('.tt-toolbar, .tt-filter-row, table')) return false
    const ph = (i.getAttribute('placeholder') || '').toLowerCase()
    // ช่องที่ placeholder ไม่มีคำว่า "ค้นหา" แต่ id บอกว่าเป็นช่องค้นหา (เช่น #bk-search "ชื่อ รุ่น เบอร์...") ก็นับด้วย
    return i.type === 'search' || /ค้นหา|search|🔍/.test(ph) || /search|(^|-)q$/i.test(i.id || '')
  })
}

// (v1.0.956) ป้ายบอกว่าตารางนี้ "คอลัมน์เยอะ" ให้ CSS ลดช่องไฟ (layout.css → table[data-cols])
// แทน selector table:has(> thead > tr > th:nth-child(N)) เดิม ที่ทำให้ตารางใหญ่ค้างเกือบ 1 นาที
// นับช่องในแถวหัวตารางที่ยาวที่สุด (ตรงกับ selector เดิม) · 10–11 คอลัมน์ = "10" · 12 = "12" · 13 ขึ้นไป = "13"
export function wideColsTag(n) {
  return n >= 13 ? '13' : n >= 12 ? '12' : n >= 10 ? '10' : ''
}
export function markWideTable(table) {
  const rows = table?.querySelectorAll?.(':scope > thead > tr') || []
  const tag = wideColsTag(Math.max(0, ...[...rows].map(r => r.children.length)))
  if (tag) { if (table.dataset.cols !== tag) table.dataset.cols = tag }
  else if (table?.dataset?.cols) delete table.dataset.cols
}

// เสริมตารางที่มีอยู่แล้วทั้งหมดในโหนด
function enhanceAllIn(root) {
  if (!root) return
  const tables = root.matches?.('table') ? [root] : [...(root.querySelectorAll?.('table') || [])]
  tables.forEach(t => {
    if (t.closest('#__lamom_print_frame')) return
    try { markWideTable(t) } catch (e) {}
    if (t.closest('.ai-tbl')) return // ตารางในคำตอบ AI สั้นอยู่แล้ว ไม่ต้องมีปุ่มกรอง
    try { autoCards(t) } catch (e) {}
    try { enhanceTable(t) } catch (e) {}
  })
}

let observer = null
export function initAutoTableTools() {
  // เสริมของที่มีอยู่ตอนนี้
  enhanceAllIn(document.body)
  if (observer) return
  let pending = false
  const pendingNodes = []
  observer = new MutationObserver(muts => {
    muts.forEach(m => m.addedNodes && m.addedNodes.forEach(n => { if (n.nodeType === 1) pendingNodes.push(n) }))
    if (pending) return
    pending = true
    requestAnimationFrame(() => {
      pending = false
      const nodes = pendingNodes.splice(0)
      nodes.forEach(n => enhanceAllIn(n))
      new Set(nodes.map(n => n.tagName === 'TR' && n.closest('table')).filter(Boolean)).forEach(t => { try { autoCards(t) } catch (e) {} })
    })
  })
  observer.observe(document.body, { childList: true, subtree: true })
}
