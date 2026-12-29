/**
 * VIN Decoder & Vehicle Lookup — ค้นหารถจาก VIN/ทะเบียน
 * Route: /dms/vin-lookup
 */
import { listInsurance } from '../../utils/insuranceLoad.js'
import { formatDate, formatCurrency, todayBangkok, toDateStr, toDate } from '../../utils/format.js'
import { carOf } from '../../utils/carLabel.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listAllDocs, listLive, createDoc } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'

// (v1.0.335) เดิมรถปลอม 4 คัน (DEMO_VEHICLES) ถูกผสมเข้ากับผลค้นหาจริงถาวรเสมอ (ไม่ใช่แค่ตอนไม่มีข้อมูล
// จริง) และปุ่ม "ประวัติซ่อม" สร้างประวัติซ่อมปลอมขึ้นมาทุกครั้งไม่ว่าจะเป็นรถจริงหรือปลอม ปุ่ม "นัดเช็คระยะ"
// ก็แค่โชว์ toast สำเร็จ ไม่บันทึกอะไรจริงเลย — แก้ให้ใช้ข้อมูลรถจริงจากใบจอง (bookings — มี vin/whitePlate/
// redPlate/custName/phone จริงอยู่แล้ว ไม่ใช่ vehicles/Stock ที่เป็นสต็อกก่อนขาย ไม่มีข้อมูลเจ้าของ) จับคู่
// ประวัติซ่อมจริงจาก job_cards และประกันจริงจาก insurance_policies ด้วยทะเบียนจริง ไม่มีข้อมูลสเปกแบตเตอรี่/
// มอเตอร์/ประกันแบตจริงในระบบเลย จึงตัดออก (ไม่ควรแต่งขึ้น) ปุ่ม "นัดเช็คระยะ" เขียนจริงลง job_cards
// (status:'waiting' — เหมือนที่หน้า Job Cards ใช้จริง)

const flat = x => String(x || '').toUpperCase().replace(/[^A-Z0-9ก-๙]/g, '')
/** ตรงเป๊ะก่อน ไม่มีค่อยหาบางส่วน (เลขตัวถังต้องพิมพ์ 4 ตัวขึ้นไป) */
export function findCars(cars, q) {
  const k = flat(q)
  if (!k) return []
  const exact = cars.filter(v => flat(v.vin) === k || flat(v.plate) === k)
  return exact.length ? exact : k.length < 3 ? [] : cars.filter(v => (k.length >= 4 && flat(v.vin).includes(k)) || flat(v.plate).includes(k))
}

export default async function VinDecoderPage(container) {
  const myGen = container.__routerGen
  let vehicles = []
  let result = null
  let notFound = false, many = []
  let query = ''
  let loading = true

  async function loadData() {
    loading = true
    let bookings = [], jobs = [], policies = []
    try { bookings = await listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc') } catch {}
    try { jobs = await listAllDocs('job_cards', companyScopeFilters(), 'createdAt', 'desc') } catch {}
    try { policies = (await listInsurance()).filter(p => p.status !== 'cancelled').sort((a, b) => b.endDate.localeCompare(a.endDate)) } catch {}
    if (container.__routerGen !== myGen) return

    const realBookings = bookings.filter(b => !b.deleted && b.status !== 'ถอนจอง' && (b.vin || b.whitePlate || b.redPlate))
    vehicles = realBookings.map(b => {
      const plate = b.whitePlate || b.redPlate || ''
      const matchedJobs = jobs.filter(j => (plate && j.plate === plate) || (b.custName && j.custName === b.custName))
        .sort((a, z) => (toDate(z.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0))
      const matchedPolicy = policies.find(p => (plate && p.plate === plate) || p.custName === b.custName)
      return {
        vin: b.vin || '',
        plate,
        model: carOf(b) || '-',
        color: b.colorOut || '',
        owner: b.custName || '',
        phone: b.phone || '',
        purchaseDate: b.actualDeliveryDate || b.deliveryDate || b.bookingDate || toDateStr(b.createdAt),
        serviceCount: matchedJobs.length,
        lastService: matchedJobs[0]?.createdAt || '',
        insurer: matchedPolicy?.insurer || '',
        _jobs: matchedJobs,
      }
    })
    // (v1.0.3319) รถในสต็อกที่ยังไม่มีเจ้าของก็ค้นเจอ
    const sold = new Set(vehicles.map(v => v.vin.toUpperCase()).filter(Boolean))
    try {
      const stock = await listLive('vehicles', companyScopeFilters(), 'createdAt', 'desc', 3000)
      vehicles.push(...stock.filter(v => (v.vin || v.plate) && !sold.has(String(v.vin || '').toUpperCase())).map(v => ({ vin: v.vin || '', plate: v.plate || '', model: carOf(v) || '-', color: v.color || '', stock: STOCK[v.status] || v.status || 'ในสต็อก', price: Number(v.price) || 0, _jobs: [] })))
    } catch {}
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🔎 ค้นรถจากเลขตัวถัง / ทะเบียน</div>
            <div class="page-subtitle">พิมพ์เลขตัวถังหรือทะเบียน เห็นเจ้าของ ประวัติซ่อม และรถในสต็อก</div>
          </div>
        </div>
        </section>

        <!-- Search box -->
        <div class="card" style="padding:20px;max-width:560px;margin:0 auto 16px">
          <div style="display:flex;gap:8px">
            <input class="input" id="vin-input" placeholder="เลขตัวถัง (หรือ 6 ตัวท้าย) หรือทะเบียน" value="${escHtml(query)}" style="flex:1;font-size:0.9rem;padding:10px 12px">
            <button class="btn btn-primary" id="search-btn">🔎 ค้นหา</button>
          </div>
          <div style="font-size:0.7rem;color:var(--text-muted);margin-top:8px">
            ใส่แค่บางส่วนก็ได้ ถ้าเจอหลายคันจะขึ้นให้เลือก
          </div>
        </div>

        ${notFound ? `
          <div class="card" style="padding:30px;max-width:560px;margin:0 auto;text-align:center">
            <div style="font-size:2rem;margin-bottom:8px">🔍</div>
            <div style="font-weight:700">ไม่พบข้อมูลรถ "${escHtml(query)}"</div>
            <div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px">ตรวจสอบ VIN/ทะเบียนอีกครั้ง หรือรถอาจไม่ได้ซื้อจากเรา</div>
          </div>
        ` : ''}

        ${many.length ? `<div class="card" style="padding:0;max-width:560px;margin:0 auto 16px;overflow:hidden">${many.map((v, i) => `<button class="vin-pick" data-i="${i}" style="display:block;width:100%;text-align:left;padding:12px 16px;border:0;border-top:${i ? 1 : 0}px solid var(--border);background:none;color:inherit;font:inherit;cursor:pointer"><b>${escHtml(v.model)}</b> ${escHtml(v.plate)}<div style="font-size:0.78rem;color:var(--text-muted)">${escHtml(v.owner || v.stock || '')} · ${escHtml(v.vin || 'ไม่มีเลขตัวถัง')}</div></button>`).join('')}</div>` : ''}

        ${result ? `
          <div style="max-width:680px;margin:0 auto">
            <!-- Vehicle card -->
            <div class="card" style="padding:18px;margin-bottom:12px">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:14px">
                <div>
                  <div style="font-weight:900;font-size:1.2rem">${escHtml(result.model)}</div>
                  <div style="font-size:0.78rem;color:var(--text-muted);font-family:monospace">เลขตัวถัง: ${escHtml(result.vin || '-')}</div>
                </div>
                <div style="text-align:right">
                  <div style="font-weight:700;font-size:1rem">${escHtml(result.plate || '-')}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">${result.color ? 'สี' + escHtml(result.color) : ''}</div>
                </div>
              </div>
              ${result.stock ? `<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><span>📦 ${escHtml(result.stock)}${result.price ? ` · ${formatCurrency(result.price)}` : ''}</span><a class="btn btn-sm btn-primary" href="/dms/stock?q=${encodeURIComponent(result.vin || result.plate)}">เปิดในสต็อก</a></div>` : `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
                ${spec('📅 ซื้อเมื่อ', formatDate(result.purchaseDate))}
                ${spec('🔧 เข้าศูนย์', result.serviceCount + ' ครั้ง')}
                ${spec('📆 ซ่อมล่าสุด', result.lastService ? formatDate(result.lastService) : '-')}
              </div>`}
            </div>

${result.stock ? '' : `<div class="card" style="padding:14px;margin-bottom:12px">
              <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">👤 เจ้าของรถ</div>
              <div style="display:flex;justify-content:space-between;align-items:center">
                <div>
                  <div style="font-weight:700;font-size:0.9rem">${escHtml(result.owner || '-')}</div>
                  <div style="font-size:0.73rem;color:var(--text-muted)">📞 ${escHtml(result.phone || '-')}${result.insurer ? ' · 🛡 ' + escHtml(result.insurer) : ''}</div>
                </div>
                <div style="display:flex;gap:6px">
                  <button class="btn btn-xs btn-secondary" id="view-history-btn">📖 ประวัติซ่อม</button>
                  <button class="btn btn-xs btn-primary" id="book-service-btn">📅 นัดเช็คระยะ</button>
                </div>
              </div>
            </div>`}
          </div>
        ` : ''}
      </div>
    `

    function doSearch(q) {
      query = q.trim()
      const hit = findCars(vehicles, query)
      result = hit.length === 1 ? hit[0] : null; many = hit.length > 1 ? hit.slice(0, 20) : []
      notFound = !hit.length && query !== ''
      renderPage()
    }

    document.getElementById('search-btn')?.addEventListener('click', () => doSearch(document.getElementById('vin-input')?.value || ''))
    document.getElementById('vin-input')?.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(e.target.value) })
    container.querySelectorAll('.vin-pick').forEach(b => b.addEventListener('click', () => { result = many[b.dataset.i]; many = []; renderPage() }))
    document.getElementById('view-history-btn')?.addEventListener('click', () => {
      const history = result._jobs || []
      openModal({
        title: '📖 ประวัติซ่อม — ' + escHtml(result.plate),
        size: 'md',
        body: `
          <div style="font-size:0.82rem">
            <div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:10px">🚗 ${escHtml(result.model)} · 👤 ${escHtml(result.owner || '-')} · 📞 ${escHtml(result.phone || '-')}</div>
            ${history.length ? `<table style="width:100%;border-collapse:collapse;font-size:0.76rem">
              <thead>
                <tr style="border-bottom:2px solid var(--border);background:var(--surface-2)">
                  <th style="padding:7px 9px;text-align:left">วันที่</th>
                  <th style="padding:7px 9px;text-align:left">รายการ</th>
                  <th style="padding:7px 9px;text-align:right">ค่าแรง</th>
                </tr>
              </thead>
              <tbody>
                ${history.map(h => `<tr style="border-bottom:1px solid var(--border-subtle)">
                  <td style="padding:6px 9px;color:var(--text-muted)">${formatDate(h.createdAt)}</td>
                  <td style="padding:6px 9px">${escHtml(h.desc || h.type || '-')}</td>
                  <td style="padding:6px 9px;text-align:right;font-weight:700;color:var(--success)">${formatCurrency(h.labor || 0)}</td>
                </tr>`).join('')}
              </tbody>
            </table>` : `<div class="empty-state" style="padding:16px"><div class="empty-icon">🔧</div><div class="empty-title">ยังไม่มีประวัติซ่อมในระบบ</div></div>`}
          </div>
        `
      })
    })
    document.getElementById('book-service-btn')?.addEventListener('click', () => {
      // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
      // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
      const today = todayBangkok()
      openModal({
        title: '📅 นัดเช็คระยะ — ' + escHtml(result.plate),
        size: 'sm',
        body: `
          <div style="font-size:0.82rem;display:flex;flex-direction:column;gap:10px">
            <div style="font-size:0.74rem;color:var(--text-muted)">🚗 ${escHtml(result.model)} · 👤 ${escHtml(result.owner || '-')}</div>
            <div><label style="font-size:0.74rem;color:var(--text-muted)">วันที่นัด *</label>
              <input id="bk-date" type="date" class="input" value="${__escA(today)}" min="${today}"></div>
            <div><label style="font-size:0.74rem;color:var(--text-muted)">ประเภทงาน *</label>
              <select id="bk-type" class="input">
                <option>ตรวจเช็คระยะ</option><option>ล้างรถ / แว็กซ์</option>
                <option>เปลี่ยนยาง</option><option>ตรวจระบบเบรก</option>
                <option>ตรวจแบตเตอรี่รถไฟฟ้า</option><option>อื่นๆ</option>
              </select>
            </div>
            <div><label style="font-size:0.74rem;color:var(--text-muted)">หมายเหตุ</label>
              <input id="bk-note" class="input" placeholder="รายละเอียดเพิ่มเติม..."></div>
          </div>
        `,
        confirmText: '📅 ยืนยันนัด',
        async onConfirm() {
          const date = document.getElementById('bk-date')?.value
          const type = document.getElementById('bk-type')?.value
          const note = document.getElementById('bk-note')?.value?.trim()
          if (!date) { showToast('กรุณาเลือกวันนัด', 'error'); return false }
          try {
            await createDoc('job_cards', {
              custName: result.owner || '-', phone: result.phone || '', brand: (result.model||'').split(' ')[0]||'', model: result.model || '',
              plate: result.plate || '', vin: result.vin || '', type: 'service', status: 'waiting',
              desc: `${type}${note ? ' — ' + note : ''}`, scheduledDate: date, parts: [], labor: 0,
              companyId: myEffectiveCompanyId(),
            })
            showToast(`📅 นัด ${result.owner} — ${type} วันที่ ${formatDate(date)} แล้ว ดูได้ที่ใบงานซ่อม`, 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        }
      })
    })
  }

  await loadData()
}

const STOCK = { available: 'ว่างพร้อมขาย', reserved: 'มีคนจองแล้ว', sold: 'ขายแล้ว', transit: 'กำลังมา', pdi: 'กำลังตรวจสภาพ', demo: 'รถทดลองขับ' }

function spec(l, v) { return `<div style="background:var(--surface-2);padding:8px 10px;border-radius:var(--radius-sm)"><div style="font-size:0.63rem;color:var(--text-muted)">${l}</div><div style="font-weight:700;font-size:0.78rem">${escHtml(String(v ?? ''))}</div></div>` }
