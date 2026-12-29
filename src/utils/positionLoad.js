// โหลดทุกชุดของฐานะร้านวันนี้ · อ่านชุดไหนไม่ได้ บอกชื่อไว้ ไม่นับเป็นศูนย์
import { listLive, listAllDocs, readDoc } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { todayBangkok } from './format.js'
import { loadMoney } from './moneyLoad.js'
import { moneyRows, balanceAt } from './moneyBook.js'
import { stockAsOf } from './stockAsOf.js'
import { openBalances } from './openBalances.js'
import { loadPurchases } from './billLoad.js'
import { loadOwed } from './owedLoad.js'
import { loadDebts } from './debtLoad.js'
import { openDebts } from './debtRows.js'
import { payoffBills } from './tradeClear.js'
import { loanWaits } from './payrollAuto.js'
import { rightStats } from './serviceRights.js'
import { chainsByAcct } from './bankChain.js'
import { shopPosition, paidStock, bankCheck } from './shopPosition.js'

export async function loadPosition() {
  const f = companyScopeFilters(), today = todayBangkok(), missing = []
  const get = (name, p) => p.catch(() => { missing.push(name); return null })
  const [raw, set, vehicles, bookings, used, orders, owed, debts, parts, loans, assets, floor, trades, rights, more, bank] = await Promise.all([
    loadMoney(['sales', 'payments', 'claims', 'petty', 'partners', 'approvals', 'bills', 'payroll', 'manual', 'consign', 'used', 'policies', 'programs', 'warranty', 'cancelled', 'loans', 'deposits', 'refunds', 'taxes']), get('ยอดยกมา', readDoc('finance_settings', 'cash_flow')),
    get('สต็อกรถ', listAllDocs('vehicles', f, 'arrivedAt', 'desc')), get('ใบจอง', listAllDocs('bookings', f, 'createdAt', 'desc')), get('รถมือสอง', listLive('used_cars', [], 'date', 'desc', 2000)), get('ใบสั่งซื้อ', loadPurchases()),
    get('เงินที่คนอื่นค้างร้าน', loadOwed()), get('ลูกหนี้', loadDebts()), get('อะไหล่', listLive('parts', f, 'name', 'asc', 3000)), get('เงินกู้พนักงาน', listLive('staff_loans', f, 'date', 'desc', 2000)),
    get('ทรัพย์สิน', listLive('assets', f, 'purchaseDate', 'desc', 2000)), get('วงเงินซื้อรถ', listLive('floor_plan', f, 'drawDate', 'desc', 2000)), get('รถเทิร์น', listLive('trade_ins', f, 'date', 'desc', 2000)), get('สิทธิ์บริการ', listLive('service_rights', [], 'createdAt', 'desc', 2000)), get('รายการที่กรอกเอง', listLive('monthly_close_items', [['period', '==', 'position'], ...f], 'createdAt', 'asc', 200)),
    get('รายการธนาคาร', listLive('bank_transactions', f, 'date', 'desc', 5000)),
  ])
  missing.push(...raw.missing, ...(owed?.missing || []))
  const rows = moneyRows(raw), open0 = typeof set?.startBalance === 'number' ? set : null, stock = vehicles && bookings && used ? stockAsOf({ vehicles, bookings, used }, today) : null
  return { extra: more || [], ...shopPosition({
    cash: balanceAt(rows, open0, today), paid: paidStock(stock, floor, open0?.startDate), bank: bankCheck(chainsByAcct(bank || []), day => balanceAt(rows, open0, day)),
    stock,
    open: bookings && orders ? openBalances({ bookings, orders, claims: raw.claims, payroll: raw.payroll, deposits: raw.deposits }, today) : null,
    payoffs: trades && payoffBills(trades.filter(t => t.receivedDate), today), rights: rights && rightStats(rights, today),
    parts, owed, debts: debts && openDebts(debts), loans: loans && loans.filter(l => !loanWaits(l)), assets, floor, extra: more, missing: [...new Set(missing)],
  }, today) }
}
