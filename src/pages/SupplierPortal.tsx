import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import { BadgeCheck, CheckCircle2, ClipboardList, FileSearch, FileSignature, IndianRupee, Inbox, Layers, Scale, Wrench } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { EASE, Empty, Kpi, Panel, Pill, Stagger, type Tone } from '../components/ui'
import { type SupplierClaim, api, inr } from '../lib/api'
import { useData } from '../lib/hooks'

const STATUS: Record<SupplierClaim['status'], { label: string; tone: Tone }> = {
  SUBMITTED_TO_SUPPLIER: { label: 'To pay', tone: 'warn' }, RECOVERED: { label: 'Paid', tone: 'ok' }, DISPUTED: { label: 'Disputed', tone: 'bad' },
}
const StatusPill = ({ s }: { s: SupplierClaim['status'] }) => <Pill tone={STATUS[s].tone}>{STATUS[s].label}</Pill>

/** Supplier dashboard: what the manufacturer claims from us, by part and batch. */
export function SupplierDashboard() {
  const nav = useNavigate()
  const { data: d } = useData(api.supplierSummary, [], 10000)
  if (!d) return <div className="flex h-64 items-center justify-center text-sm text-mute">Loading…</div>
  const open = (n?: string, tab?: string) => nav(`/recoveries${n ? `?claim=${n}` : tab ? `?tab=${tab}` : ''}`)
  const max = Math.max(...d.by_part.map((p) => p.amount), 1)
  return (
    <div className="flex flex-col gap-5">
      <Stagger className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi icon={<IndianRupee size={16} />} label="To pay" value={d.to_pay} prefix="₹" tone="warn" foot={`${d.open} warranty claim(s) open`} onClick={() => open(undefined, 'open')} />
        <Kpi icon={<Inbox size={16} />} label="Open claims" value={d.open} tone="cyan" foot="Accept and pay, or dispute" onClick={() => open(undefined, 'open')} />
        <Kpi icon={<BadgeCheck size={16} />} label="Paid" value={d.paid} prefix="₹" tone="ok" foot="Recoveries settled" onClick={() => open(undefined, 'done')} />
        <Kpi icon={<Scale size={16} />} label="Disputed" value={d.disputed} tone="bad" foot="Sent back with a reason" onClick={() => open(undefined, 'done')} />
      </Stagger>
      <div className="grid gap-5 xl:grid-cols-[1fr_1.6fr]">
        <Panel title="Claims by part" sub="Value claimed and the batches involved" icon={<Layers size={14} />} tone="bad">
          <div className="space-y-3 px-4 pb-4">
            {d.by_part.map((p) => (
              <div key={p.part}>
                <div className="flex justify-between text-[12.5px]"><span className="font-medium text-ink">{p.part}</span><span className="num text-mute">{p.claims} · {inr(p.amount)}</span></div>
                <div className="num text-[11px] text-mute">Batch {p.batches.join(', ') || '—'}</div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-rose-400 to-red-500" initial={{ width: 0 }} animate={{ width: `${(p.amount / max) * 100}%` }} transition={{ duration: 0.8, ease: EASE }} />
                </div>
              </div>
            ))}
            {!d.by_part.length && <Empty>No warranty claims from the manufacturer.</Empty>}
          </div>
        </Panel>
        <Panel title="Latest warranty claims" icon={<ClipboardList size={14} />} tone="violet"
          right={<button className="text-[12px] font-medium text-cyan hover:underline" onClick={() => open()}>All claims</button>}>
          <table className="w-full text-left text-[12.5px]">
            <thead><tr className="border-y border-slate-100 text-[11px] uppercase tracking-wide text-mute">
              {['Claim', 'Part · batch', 'Failed at', 'Status', 'Amount'].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {d.recent.map((r, i) => (
                <motion.tr key={r.recovery_number} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.04 }}
                  onClick={() => open(r.recovery_number)} className="cursor-pointer border-b border-slate-50 transition-colors hover:bg-indigo-50/50">
                  <td className="num px-4 py-2.5 font-medium">{r.recovery_number}<div className="text-[11px] font-normal text-mute">{r.claim_number}</div></td>
                  <td className="px-4 py-2.5">{r.part}<div className="num text-[11px] text-mute">{r.batch_code}</div></td>
                  <td className="num px-4 py-2.5">{r.months_in_service ?? '—'} mo<div className="text-[11px] text-mute">{r.odometer_km.toLocaleString('en-IN')} km</div></td>
                  <td className="px-4 py-2.5"><StatusPill s={r.status} /></td>
                  <td className="num px-4 py-2.5">{inr(r.amount)}</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {!d.recent.length && <Empty>Nothing yet.</Empty>}
        </Panel>
      </div>
    </div>
  )
}

const TABS = [
  { key: 'open', label: 'To pay', match: (r: SupplierClaim) => r.status === 'SUBMITTED_TO_SUPPLIER' },
  { key: 'done', label: 'Answered', match: (r: SupplierClaim) => r.status !== 'SUBMITTED_TO_SUPPLIER' },
]

/** Warranty claims raised against the supplier: evidence, contract terms, and the supplier's answer. */
export function SupplierClaims() {
  const { data, refresh } = useData(api.supplierClaims, [], 10000)
  const [params] = useSearchParams()
  const [tab, setTab] = useState(params.get('tab') ?? 'open')
  const [sel, setSel] = useState<string | null>(params.get('claim'))
  const rows = data ?? []
  const list = useMemo(() => rows.filter(TABS.find((t) => t.key === tab)!.match), [rows, tab])
  const current = rows.find((r) => r.recovery_number === sel) ?? null
  useEffect(() => {
    const want = params.get('claim'), r = want && rows.find((x) => x.recovery_number === want)
    if (r) { setSel(want); setTab(r.status === 'SUBMITTED_TO_SUPPLIER' ? 'open' : 'done') }
  }, [params, rows.length]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!sel && list.length) setSel(list[0].recovery_number) }, [list, sel])

  return (
    <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
      <Panel title="Warranty claims" icon={<ClipboardList size={14} />} tone="violet" className="flex flex-col xl:h-[calc(100vh-130px)] xl:min-h-[540px]"
        right={
          <div className="flex rounded-lg bg-slate-100 p-0.5 text-[12px] font-medium">
            {TABS.map((t) => (
              <button key={t.key} onClick={() => { setTab(t.key); setSel(null) }} className="relative whitespace-nowrap rounded-md px-2.5 py-1">
                {tab === t.key && <motion.span layoutId="tab-supplier" className="absolute inset-0 rounded-md bg-white shadow-sm" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                <span className={clsx('relative', tab === t.key ? 'text-ink' : 'text-mute')}>{t.label} <span className="num">{rows.filter(t.match).length}</span></span>
              </button>
            ))}
          </div>
        }>
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
          {!list.length && <Empty icon={<Inbox size={22} className="text-slate-300" />}>Nothing here.</Empty>}
          <AnimatePresence initial={false}>
            {list.map((r) => (
              <motion.button key={r.recovery_number} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20 }} onClick={() => setSel(r.recovery_number)}
                className={clsx('w-full rounded-lg px-3 py-2.5 text-left transition-colors', sel === r.recovery_number ? 'bg-indigo-50/80 ring-1 ring-inset ring-indigo-200' : 'hover:bg-slate-50')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="num text-[13px] font-semibold text-ink">{r.recovery_number}</span>
                  <span className="num text-[12.5px] font-medium text-ink">{inr(r.amount)}</span>
                </div>
                <div className="mt-0.5 truncate text-[12px] text-slate-600">{r.part} · batch {r.batch_code} · {r.vehicle_model}</div>
                <div className="mt-1.5"><StatusPill s={r.status} /></div>
              </motion.button>
            ))}
          </AnimatePresence>
        </div>
      </Panel>
      <AnimatePresence mode="wait">
        {current ? (
          <motion.div key={current.recovery_number} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.3, ease: EASE }}>
            <ClaimView r={current} onChanged={refresh} />
          </motion.div>
        ) : (
          <Panel className="flex min-h-[420px] items-center justify-center"><Empty icon={<FileSearch size={24} className="text-slate-300" />}>Select a claim.</Empty></Panel>
        )}
      </AnimatePresence>
    </div>
  )
}

function Fact({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] text-mute">{label}</div>
      <div className="truncate text-[13.5px] font-medium text-ink">{value ?? '—'}</div>
      {sub && <div className="truncate text-[11.5px] text-slate-500">{sub}</div>}
    </div>
  )
}

function ClaimView({ r, onChanged }: { r: SupplierClaim; onChanged: () => void }) {
  const [note, setNote] = useState('')
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const open = r.status === 'SUBMITTED_TO_SUPPLIER'
  const act = async (action: 'ACCEPT' | 'DISPUTE') => {
    if (action === 'DISPUTE' && !note.trim()) { setErr('Say why you dispute it; the manufacturer sees the reason.'); return }
    setBusy(action); setErr(null)
    try { await api.supplierRespond(r.recovery_number, action, note, ref); setNote(''); setRef(''); onChanged() }
    catch (e) { setErr((e as Error).message.replace(/^\d+: /, '')) } finally { setBusy(null) }
  }
  return (
    <div className="flex flex-col gap-5">
      <Panel hot={open}>
        <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-5">
          <div>
            <div className="flex items-center gap-2.5"><span className="num text-[22px] font-semibold tracking-tight text-ink">{r.recovery_number}</span><StatusPill s={r.status} /></div>
            <div className="mt-0.5 text-[12.5px] text-mute">{r.part} · {r.part_number} · manufacturer claim {r.claim_number}{r.supplier_reference && ` · ref ${r.supplier_reference}`}</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-mute">Part {inr(r.part_amount)} + labour {inr(r.labour_amount)}</div>
            <div className="num text-[24px] font-semibold tracking-tight text-ink">{inr(r.amount)}</div>
            {open && <div className="text-[11px] text-warn">Answer by {r.submit_by}</div>}
          </div>
        </div>
      </Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Failed part" icon={<Wrench size={14} />} tone="warn">
          <div className="grid grid-cols-2 gap-3 px-4 pb-4">
            <Fact label="Batch · serial" value={r.batch_code} sub={r.serial_number} />
            <Fact label="Vehicle" value={r.vehicle_model} sub={`${r.odometer_km.toLocaleString('en-IN')} km`} />
            <Fact label="Fitted" value={r.fitted_on} sub={`Failed ${r.repair_date}`} />
            <Fact label="In service" value={r.months_in_service != null ? `${r.months_in_service} months` : null} sub={r.cause?.replace(/_/g, ' ').toLowerCase()} />
            <div className="col-span-2"><Fact label="Failure" value={r.failure} /></div>
          </div>
        </Panel>
        <Panel title="Supply contract" icon={<FileSignature size={14} />} tone="violet">
          <div className="grid grid-cols-2 gap-3 px-4 pb-4">
            <Fact label="Contract" value={r.contract?.number} sub={r.contract?.coverage} />
            <Fact label="Cover ends" value={r.contract?.window_end} />
            <Fact label="Part recovery" value={r.contract ? `${r.contract.parts_pct}%` : null} sub={inr(r.part_amount)} />
            <Fact label="Labour recovery" value={r.contract ? `${r.contract.labour_pct}%` : null} sub={inr(r.labour_amount)} />
          </div>
        </Panel>
      </div>
      <Panel title="Workshop evidence" sub="What the mechanic reported for your part checks" icon={<CheckCircle2 size={14} />} tone="ok">
        <div className="grid gap-x-6 gap-y-2.5 px-4 pb-4 sm:grid-cols-2">
          {r.evidence.map((e) => <Fact key={e.key} label={e.label} value={e.value ?? 'Not reported'} />)}
          {!r.evidence.length && <Empty>No evidence recorded.</Empty>}
        </div>
      </Panel>
      {open ? (
        <Panel title="Your answer" sub="Accept and pay, or dispute with a reason the manufacturer will see" icon={<Scale size={14} />} tone="cyan">
          <div className="space-y-3 px-4 pb-4">
            <div className="grid gap-2 sm:grid-cols-[1fr_200px]">
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="field resize-none" placeholder="Note (needed to dispute)" />
              <input value={ref} onChange={(e) => setRef(e.target.value)} className="field num" placeholder="Payment reference" />
            </div>
            {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-bad ring-1 ring-red-200">{err}</div>}
            <div className="flex justify-end gap-2">
              <button className="btn-bad" disabled={!!busy} onClick={() => act('DISPUTE')}><Scale size={15} /> {busy === 'DISPUTE' ? 'Saving…' : 'Dispute'}</button>
              <button className="btn-ok" disabled={!!busy} onClick={() => act('ACCEPT')}><BadgeCheck size={15} /> {busy === 'ACCEPT' ? 'Saving…' : `Accept & pay ${inr(r.amount)}`}</button>
            </div>
          </div>
        </Panel>
      ) : (
        <Panel>
          <div className="grid gap-4 px-5 py-4 sm:grid-cols-3">
            <Fact label="Answer" value={r.status === 'RECOVERED' ? 'Accepted and paid' : 'Disputed'} sub={r.responded_by} />
            <Fact label={r.status === 'RECOVERED' ? 'Payment reference' : 'Reason'} value={r.status === 'RECOVERED' ? r.payment_reference : r.note} />
            <Fact label="On" value={r.responded_at ? new Date(r.responded_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : null} sub={r.status === 'RECOVERED' ? r.note : undefined} />
          </div>
        </Panel>
      )}
    </div>
  )
}
