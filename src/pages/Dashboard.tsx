import clsx from 'clsx'
import { motion } from 'framer-motion'
import {
  BadgeCheck, Building2, ClipboardList, Factory, HelpCircle, IndianRupee, KeyRound, Layers, MessageSquare, PackageX, Repeat, Wallet, Warehouse, Wrench,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { EASE, Empty, Kpi, Panel, Spark, Stagger } from '../components/ui'
import { type ClaimBrief, type ClaimStage, MECHANIC_STATUS, type PartFailure, type Role, type RoleDashboard, api, inr } from '../lib/api'
import { useData } from '../lib/hooks'
import { StagePill, VerdictPill } from './ClaimDesk'
import { Pill } from '../components/ui'

/** One dashboard per role, from /dashboard/role. */
export default function Dashboard({ role }: { role: Role }) {
  const { data: d } = useData(api.roleDashboard, [], 10000)
  if (!d) return <div className="flex h-64 items-center justify-center text-sm text-mute">Loading…</div>
  return role === 'mechanic' ? <Mechanic d={d} /> : role === 'showroom' ? <Showroom d={d} /> : <Manufacturer d={d} />
}

function Mechanic({ d }: { d: RoleDashboard }) {
  const nav = useNavigate()
  return (
    <div className="flex flex-col gap-5">
      <Stagger className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi icon={<Wrench size={16} />} label="Services reported" value={d.services_done} tone="cyan" foot="Failure reports you filed" onClick={() => nav('/history')} />
        <Kpi icon={<ClipboardList size={16} />} label="Tickets waiting" value={d.open_job_cards} tone="warn" foot="Open on the workbench" onClick={() => nav('/workbench')} />
        <Kpi icon={<MessageSquare size={16} />} label="Questions for you" value={d.questions_waiting} tone="bad" foot="From the showroom" onClick={() => nav('/history?tab=act')} />
        <Kpi icon={<BadgeCheck size={16} />} label="Warranty approved" value={d.by_stage?.REIMBURSED ?? 0} tone="ok" foot="Your reports closed as free repairs" onClick={() => nav('/history')} />
      </Stagger>
      <div className="grid gap-5 xl:grid-cols-3">
        <Panel title="Services per month" icon={<Wrench size={14} />} tone="cyan">
          <div className="px-4 pb-4">
            <Spark data={(d.monthly ?? []).map((m) => m.count)} height={80} />
            <div className="mt-1 flex justify-between text-[10.5px] text-mute">{(d.monthly ?? []).map((m) => <span key={m.month} className="num">{m.month.slice(5)}</span>)}</div>
          </div>
        </Panel>
        <Failures title="Repeated part failures" rows={d.repeated_failures ?? []} />
        <StatusSplit data={d.by_stage ?? {}} onOpen={() => nav('/history')} />
      </div>
      <Recent title="Your recent reports" rows={d.recent} onOpen={() => nav('/history')} onRow={(n) => nav(`/history?claim=${n}`)} mechanic />
    </div>
  )
}

function Showroom({ d }: { d: RoleDashboard }) {
  const nav = useNavigate()
  return (
    <div className="flex flex-col gap-5">
      <Stagger className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi icon={<Warehouse size={16} />} label="In stock" value={d.in_stock} tone="cyan" foot={`${d.sold_this_month ?? 0} sold this month`} onClick={() => nav('/vehicles')} />
        <Kpi icon={<ClipboardList size={16} />} label="To decide" value={(d.awaiting_decision ?? 0) + (d.manufacturer_questions ?? 0)} tone="warn"
          foot={`${d.open_tickets ?? 0} tickets with the mechanic`} onClick={() => nav('/tickets?tab=act')} />
        <Kpi icon={<Factory size={16} />} label="With manufacturer" value={d.with_manufacturer} tone="violet" foot={`${d.with_mechanic ?? 0} questions with the mechanic`} onClick={() => nav('/tickets?tab=wait')} />
        <Kpi icon={<IndianRupee size={16} />} label="Reimbursed" value={d.reimbursed} prefix="₹" tone="ok" foot={`${d.customer_pay ?? 0} closed as customer-pay`} onClick={() => nav('/tickets?tab=done')} />
      </Stagger>
      <div className="grid gap-5 xl:grid-cols-3">
        <Split title="Free service vs customer pays" data={d.by_verdict ?? {}} />
        <Failures title="Part failures reported by mechanics" rows={d.part_failures ?? []} />
        <Panel title="Mechanic reports" icon={<Wrench size={14} />} tone="warn">
          <div className="space-y-2 px-4 pb-4">
            {(d.mechanics ?? []).map((m) => <Bar key={m.mechanic} label={m.mechanic} value={m.reports} max={Math.max(...(d.mechanics ?? []).map((x) => x.reports), 1)} />)}
            {!d.mechanics?.length && <Empty>No reports yet.</Empty>}
          </div>
        </Panel>
      </div>
      <Recent title="Claim history" rows={d.recent} onOpen={() => nav('/tickets')} onRow={(n) => nav(`/tickets?claim=${n}`)} />
    </div>
  )
}

function Manufacturer({ d }: { d: RoleDashboard }) {
  const nav = useNavigate()
  return (
    <div className="flex flex-col gap-5">
      <Stagger className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi icon={<ClipboardList size={16} />} label="To verify" value={d.waiting_for_us} tone="warn" foot={`${inr(d.waiting_amount)} submitted by dealers`} onClick={() => nav('/claims?tab=act')} />
        <Kpi icon={<HelpCircle size={16} />} label="Asked dealerships" value={d.waiting_on_dealers} tone="violet" foot="Waiting for more information" onClick={() => nav('/claims?tab=wait')} />
        <Kpi icon={<IndianRupee size={16} />} label="Reimbursed to dealers" value={d.reimbursed} prefix="₹" tone="cyan" foot={`${d.rejected ?? 0} rejected`} onClick={() => nav('/claims?tab=done')} />
        <Kpi icon={<Repeat size={16} />} label="Paid by suppliers" value={d.supplier_paid} prefix="₹" tone="ok"
          foot={`${inr(d.supplier_owed ?? 0)} waiting for supplier payment${d.supplier_disputed ? ` · ${d.supplier_disputed} disputed` : ''}`} onClick={() => nav('/dealerships')} />
      </Stagger>
      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Dealerships" icon={<Building2 size={14} />} tone="sky" right={<button className="text-[12px] font-medium text-cyan hover:underline" onClick={() => nav('/dealerships')}>All details</button>}>
          <table className="w-full text-left text-[12.5px]">
            <thead><tr className="border-y border-slate-100 text-[11px] uppercase tracking-wide text-mute">
              {['Dealership', 'Sold', 'Claims', 'To verify', 'Reimbursed'].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {(d.dealerships ?? []).map((x, i) => (
                <motion.tr key={x.code} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.04 }} onClick={() => nav('/dealerships')}
                  className="cursor-pointer border-b border-slate-50 transition-colors hover:bg-indigo-50/50">
                  <td className="px-4 py-2.5"><div className="font-medium text-ink">{x.name}</div><div className="text-[11px] text-mute">{x.city}</div></td>
                  <td className="num px-4 py-2.5">{x.sold}</td><td className="num px-4 py-2.5">{x.claims}</td>
                  <td className="num px-4 py-2.5">{x.waiting_for_manufacturer || '—'}</td><td className="num px-4 py-2.5">{inr(x.reimbursed)}</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel title="Batches failing" sub="Supplier and production batch of failed parts" icon={<Layers size={14} />} tone="bad"
          right={<button className="text-[12px] font-medium text-cyan hover:underline" onClick={() => nav('/trace')}>Batch trace</button>}>
          <div className="space-y-2.5 px-4 pb-4">
            {(d.batches ?? []).map((b) => (
              <div key={`${b.part_number}-${b.batch_code}`} onClick={() => nav(`/trace?batch=${b.batch_code}&part=${b.part_number}`)} className="-mx-2 cursor-pointer rounded-lg px-2 py-1 transition-colors hover:bg-slate-50">
                <div className="flex justify-between text-[12px]"><span className="font-medium text-ink">{b.part_name} · <span className="num">{b.batch_code}</span></span>
                  <span className="num text-mute">{b.vehicles_failed}/{b.vehicles_fitted} · {Math.round(b.failure_rate * 100)}%</span></div>
                <div className="text-[11px] text-mute">{b.supplier_name}</div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-rose-400 to-red-500" initial={{ width: 0 }} animate={{ width: `${Math.min(100, b.failure_rate * 100)}%` }} transition={{ duration: 0.8, ease: EASE }} />
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_1.4fr]">
        <Failures title="Parts reported by showrooms" rows={d.part_failures ?? []} />
        <Recent title="Waiting for the manufacturer" rows={d.recent} onOpen={() => nav('/claims')} onRow={(n) => nav(`/claims?claim=${n}`)} />
      </div>
    </div>
  )
}

function Bar({ label, value, max, sub }: { label: string; value: number; max: number; sub?: string }) {
  return (
    <div>
      <div className="flex justify-between text-[12px]"><span className="truncate font-medium text-ink">{label}</span><span className="num text-mute">{value}</span></div>
      {sub && <div className="truncate text-[11px] text-mute">{sub}</div>}
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <motion.div className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-indigo-600" initial={{ width: 0 }} animate={{ width: `${(value / max) * 100}%` }} transition={{ duration: 0.7, ease: EASE }} />
      </div>
    </div>
  )
}

function Failures({ title, rows }: { title: string; rows: PartFailure[] }) {
  const max = Math.max(...rows.map((r) => r.count), 1)
  return (
    <Panel title={title} icon={<PackageX size={14} />} tone="bad">
      <div className="space-y-2.5 px-4 pb-4">
        {rows.map((r) => <Bar key={r.part} label={r.part} value={r.count} max={max} sub={`${r.models.join(', ')} · ${inr(r.amount)}`} />)}
        {!rows.length && <Empty>No failures reported yet.</Empty>}
      </div>
    </Panel>
  )
}

const SPLIT = [
  { key: 'WARRANTY', label: 'Free under warranty', color: 'bg-emerald-500', icon: BadgeCheck },
  { key: 'CUSTOMER_PAY', label: 'Customer pays', color: 'bg-rose-500', icon: Wallet },
  { key: 'NEED_INFO', label: 'Need more info', color: 'bg-amber-400', icon: HelpCircle },
]

function Split({ title, data }: { title: string; data: Record<string, number> }) {
  const total = SPLIT.reduce((a, s) => a + (data[s.key] ?? 0), 0) || 1
  return (
    <Panel title={title} sub="Agent analysis against the manufacturer warranty terms" icon={<KeyRound size={14} />} tone="ok">
      <div className="px-4 pb-4">
        <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
          {SPLIT.map((s, i) => <motion.div key={s.key} className={s.color} initial={{ width: 0 }} animate={{ width: `${((data[s.key] ?? 0) / total) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.1, ease: EASE }} />)}
        </div>
        <div className="mt-3 space-y-2">
          {SPLIT.map((s) => (
            <div key={s.key} className="flex items-center justify-between text-[12.5px]">
              <span className="flex items-center gap-2"><span className={clsx('h-2.5 w-2.5 rounded-full', s.color)} />{s.label}</span>
              <span className="num font-medium text-ink">{data[s.key] ?? 0}</span>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  )
}

const STATUS_ORDER: ClaimStage[] = ['AWAITING_DEALER', 'INFO_FROM_MECHANIC', 'WITH_MANUFACTURER', 'REIMBURSED', 'CUSTOMER_PAY', 'REJECTED']

/** Mechanic: where the reports stand, in the mechanic's words. */
function StatusSplit({ data, onOpen }: { data: Record<string, number>; onOpen: () => void }) {
  const rows = Object.entries(STATUS_ORDER.reduce<Record<string, number>>((acc, s) => {
    const label = MECHANIC_STATUS[s]
    acc[label] = (acc[label] ?? 0) + (data[s] ?? 0) + (s === 'WITH_MANUFACTURER' ? data.INFO_FROM_DEALER ?? 0 : 0)
    return acc
  }, {}))
  const max = Math.max(...rows.map(([, n]) => n), 1)
  return (
    <Panel title="Where your reports stand" icon={<KeyRound size={14} />} tone="ok" right={<button className="text-[12px] font-medium text-cyan hover:underline" onClick={onOpen}>Open</button>}>
      <div className="space-y-2.5 px-4 pb-4">{rows.map(([label, n]) => <Bar key={label} label={label} value={n} max={max} />)}</div>
    </Panel>
  )
}

function Recent({ title, rows, onOpen, onRow, mechanic }: { title: string; rows: ClaimBrief[]; onOpen: () => void; onRow: (claim: string) => void; mechanic?: boolean }) {
  return (
    <Panel title={title} icon={<ClipboardList size={14} />} tone="violet" right={<button className="text-[12px] font-medium text-cyan hover:underline" onClick={onOpen}>Open</button>}>
      <div className="overflow-x-auto px-2 pb-2">
        <table className="w-full text-left text-[12.5px]">
          <thead><tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-mute">
            {(mechanic ? ['Claim', 'Customer · vehicle', 'Part', 'Status'] : ['Claim', 'Customer · vehicle', 'Part', 'Analysis', 'Stage', 'Amount']).map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.claim_number} onClick={() => onRow(c.claim_number)} className="cursor-pointer border-b border-slate-50 transition-colors hover:bg-indigo-50/50">
                <td className="num px-3 py-2.5 font-medium">{c.claim_number}<div className="text-[11px] font-normal text-mute">{c.job_number ?? ''}</div></td>
                <td className="px-3 py-2.5">{c.customer_name ?? '—'}<div className="num text-[11px] text-mute">{c.registration_number}</div></td>
                <td className="px-3 py-2.5">{c.part ?? '—'}<div className="text-[11px] text-mute">{c.mechanic ?? ''}</div></td>
                {mechanic ? <td className="px-3 py-2.5"><Pill tone={c.stage === 'INFO_FROM_MECHANIC' ? 'warn' : c.stage === 'REIMBURSED' ? 'ok' : 'cyan'}>{MECHANIC_STATUS[c.stage]}</Pill></td> : <>
                  <td className="px-3 py-2.5"><VerdictPill verdict={c.verdict} /></td>
                  <td className="px-3 py-2.5"><StagePill stage={c.stage as ClaimStage} /></td>
                  <td className="num px-3 py-2.5">{inr(c.amount)}</td>
                </>}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <Empty>No claims yet.</Empty>}
      </div>
    </Panel>
  )
}

