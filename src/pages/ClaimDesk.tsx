import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle, BadgeCheck, Bot, CarFront, CheckCircle2, ClipboardList, Factory, FileSearch, HelpCircle, IndianRupee, Inbox,
  MessageSquare, Plus, Send, Store, Wallet, Wrench, XCircle,
} from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { RecoveryHandoff } from '../components/RecoveryHandoff'
import { EASE, Empty, Kpi, Panel, Pill, Stagger, type Tone } from '../components/ui'
import {
  type Claim, type ClaimCheck, type ClaimStage, type DealerAction, type InfoMessage, type JobCard, type OemAction, type Verdict, type WarrantyContract,
  STAGE_LABEL, VERDICT_LABEL, api, inr,
} from '../lib/api'
import { useData } from '../lib/hooks'

export type Who = 'showroom' | 'mechanic' | 'oem'

export const STAGE_TONE: Record<ClaimStage, Tone> = {
  AWAITING_DEALER: 'warn', INFO_FROM_MECHANIC: 'cyan', WITH_MANUFACTURER: 'violet', INFO_FROM_DEALER: 'warn',
  REIMBURSED: 'ok', CUSTOMER_PAY: 'mute', REJECTED: 'bad', VOIDED: 'mute',
}
export const VERDICT_TONE: Record<Verdict, Tone> = { WARRANTY: 'ok', CUSTOMER_PAY: 'bad', NEED_INFO: 'warn' }

export function StagePill({ stage }: { stage: ClaimStage }) {
  return <Pill tone={STAGE_TONE[stage]}>{STAGE_LABEL[stage]}</Pill>
}
/** What the mechanic sees: where the report stands, in plain words (no money, no manufacturer). */
export function MechanicStatus({ claim }: { claim: Claim }) {
  const tone: Tone = claim.stage === 'INFO_FROM_MECHANIC' ? 'warn' : claim.stage === 'REIMBURSED' ? 'ok'
    : ['CUSTOMER_PAY', 'REJECTED', 'VOIDED'].includes(claim.stage) ? 'mute' : 'cyan'
  return <Pill tone={tone}>{claim.status_label ?? STAGE_LABEL[claim.stage]}</Pill>
}
export function VerdictPill({ verdict }: { verdict: Verdict | null }) {
  return verdict ? <Pill tone={VERDICT_TONE[verdict]}>{VERDICT_LABEL[verdict]}</Pill> : null
}

// Which claims each role works on, and which are "theirs to act on" now.
const TABS: Record<Who, { key: string; label: string; stages: ClaimStage[] }[]> = {
  showroom: [
    { key: 'act', label: 'To decide', stages: ['AWAITING_DEALER', 'INFO_FROM_DEALER'] },
    { key: 'wait', label: 'In progress', stages: ['INFO_FROM_MECHANIC', 'WITH_MANUFACTURER'] },
    { key: 'done', label: 'Closed', stages: ['REIMBURSED', 'CUSTOMER_PAY', 'REJECTED', 'VOIDED'] },
  ],
  oem: [
    { key: 'act', label: 'To verify', stages: ['WITH_MANUFACTURER'] },
    { key: 'wait', label: 'Asked dealer', stages: ['INFO_FROM_DEALER', 'INFO_FROM_MECHANIC'] },
    { key: 'done', label: 'Decided', stages: ['REIMBURSED', 'REJECTED'] },
  ],
  mechanic: [
    { key: 'all', label: 'All reports', stages: ['AWAITING_DEALER', 'INFO_FROM_MECHANIC', 'WITH_MANUFACTURER', 'INFO_FROM_DEALER', 'REIMBURSED', 'CUSTOMER_PAY', 'REJECTED', 'VOIDED'] },
    { key: 'act', label: 'Questions', stages: ['INFO_FROM_MECHANIC'] },
  ],
}

/** Claim tickets (showroom), dealer claims (manufacturer) or report history (mechanic): list + detail + the role's actions. */
export default function ClaimDesk({ who }: { who: Who }) {
  const { data: claims, refresh } = useData(() => api.claimsAt(undefined, 300), [], 8000)
  const { data: jobs, refresh: refreshJobs } = useData(() => (who === 'showroom' ? api.jobCards('OPEN') : Promise.resolve([] as JobCard[])), [who], 10000)
  const tabs = TABS[who]
  const [params] = useSearchParams()
  const [tab, setTab] = useState(params.get('tab') ?? tabs[0].key)
  const [sel, setSel] = useState<string | null>(params.get('claim'))
  const [creating, setCreating] = useState(false)

  const visible = useMemo(() => {
    const all = claims ?? []
    return who === 'oem' ? all.filter((c) => !['AWAITING_DEALER', 'CUSTOMER_PAY', 'VOIDED'].includes(c.stage)) : all
  }, [claims, who])
  const byTab = (k: string) => visible.filter((c) => tabs.find((t) => t.key === k)!.stages.includes(c.stage))
  const list = byTab(tab)
  // A claim opened from a dashboard link: show the tab it is in.
  useEffect(() => {
    const want = params.get('claim')
    const c = want && visible.find((x) => x.claim_number === want)
    if (c) { setSel(want); const t = tabs.find((x) => x.stages.includes(c.stage)); if (t) setTab(t.key) }
  }, [params, visible.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const current = visible.find((c) => c.claim_number === sel) ?? null
  const act = byTab('act')

  useEffect(() => { if (!sel && list.length) setSel(list[0].claim_number) }, [list, sel])
  const reload = () => { refresh(); refreshJobs() }

  return (
    <div className="flex flex-col gap-5">
      <Stagger className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {who === 'showroom' && <>
          <Kpi icon={<ClipboardList size={16} />} label="Open tickets" value={(jobs ?? []).length} tone="cyan" foot="Waiting for the mechanic's report" />
          <Kpi icon={<Inbox size={16} />} label="To decide" value={act.length} tone="warn" foot="Mechanic reported or manufacturer asked" />
          <Kpi icon={<Factory size={16} />} label="With manufacturer" value={visible.filter((c) => c.stage === 'WITH_MANUFACTURER').length} tone="violet" foot="Submitted for reimbursement" />
          <Kpi icon={<IndianRupee size={16} />} label="Reimbursed" value={visible.reduce((a, c) => a + Number(c.stage === 'REIMBURSED' ? c.reimbursed_amount ?? 0 : 0), 0)} prefix="₹" tone="ok" foot={`${visible.filter((c) => c.stage === 'CUSTOMER_PAY').length} paid by customers`} />
        </>}
        {who === 'oem' && <>
          <Kpi icon={<Inbox size={16} />} label="To verify" value={act.length} tone="warn" foot="Submitted by dealerships" />
          <Kpi icon={<IndianRupee size={16} />} label="Value to verify" value={act.reduce((a, c) => a + Number(c.claim_amount), 0)} prefix="₹" tone="cyan" foot="Parts + labour" />
          <Kpi icon={<HelpCircle size={16} />} label="Asked dealer" value={byTab('wait').length} tone="violet" foot="Waiting for more information" />
          <Kpi icon={<BadgeCheck size={16} />} label="Reimbursed" value={visible.reduce((a, c) => a + Number(c.reimbursed_amount ?? 0), 0)} prefix="₹" tone="ok" foot="Supplier recovery follows" />
        </>}
        {who === 'mechanic' && <>
          <Kpi icon={<Wrench size={16} />} label="Reports filed" value={visible.length} tone="cyan" foot="All time" />
          <Kpi icon={<Store size={16} />} label="With the showroom" value={visible.filter((c) => c.stage === 'AWAITING_DEALER').length} tone="violet" foot="Waiting for the showroom" />
          <Kpi icon={<MessageSquare size={16} />} label="Questions for you" value={act.length} tone="warn" foot="From the showroom" />
          <Kpi icon={<BadgeCheck size={16} />} label="Warranty approved" value={visible.filter((c) => c.stage === 'REIMBURSED').length} tone="ok" foot="Closed as free repairs" />
        </>}
      </Stagger>

      {who === 'showroom' && <OpenTickets jobs={jobs ?? []} creating={creating} setCreating={setCreating} onCreated={reload} />}

      <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
        <Panel title={{ showroom: 'Claim tickets', oem: 'Dealer claims', mechanic: 'My reports' }[who]} icon={<ClipboardList size={14} />}
          tone={who === 'oem' ? 'violet' : who === 'mechanic' ? 'warn' : 'sky'} className="flex flex-col xl:h-[calc(100vh-250px)] xl:min-h-[540px]"
          right={
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-[12px] font-medium">
              {tabs.map((t) => (
                <button key={t.key} onClick={() => { setTab(t.key); setSel(null) }} className="relative whitespace-nowrap rounded-md px-2.5 py-1">
                  {tab === t.key && <motion.span layoutId={`tab-${who}`} className="absolute inset-0 rounded-md bg-white shadow-sm" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                  <span className={clsx('relative', tab === t.key ? 'text-ink' : 'text-mute')}>{t.label} <span className="num">{byTab(t.key).length}</span></span>
                </button>
              ))}
            </div>
          }>
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
            {!list.length && <Empty icon={<Inbox size={22} className="text-slate-300" />}>Nothing here.</Empty>}
            <AnimatePresence initial={false}>
              {list.map((c) => (
                <motion.button key={c.claim_number} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20 }}
                  onClick={() => setSel(c.claim_number)}
                  className={clsx('relative w-full rounded-lg px-3 py-2.5 text-left transition-colors', sel === c.claim_number ? 'bg-indigo-50/80 ring-1 ring-inset ring-indigo-200' : 'hover:bg-slate-50')}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="num text-[13px] font-semibold text-ink">{c.claim_number}{c.job_number && <span className="ml-1.5 text-[11px] font-normal text-mute">{c.job_number}</span>}</span>
                    {who !== 'mechanic' && <span className="num text-[12.5px] font-medium text-ink">{inr(c.claim_amount)}</span>}
                  </div>
                  <div className="mt-0.5 truncate text-[12px] text-slate-600">{c.customer_name ?? '—'} · {c.registration_number} · {c.part_name ?? c.part_number}</div>
                  {who === 'oem' && c.dealership_name && <div className="truncate text-[11px] text-mute">{c.dealership_name}</div>}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {who === 'mechanic' ? <MechanicStatus claim={c} /> : <><StagePill stage={c.stage} /><VerdictPill verdict={c.verdict} /></>}
                  </div>
                </motion.button>
              ))}
            </AnimatePresence>
          </div>
        </Panel>

        <AnimatePresence mode="wait">
          {current ? (
            <motion.div key={current.claim_number} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.3, ease: EASE }}>
              <ClaimDetail claim={current} who={who} onChanged={reload} />
            </motion.div>
          ) : (
            <Panel className="flex min-h-[420px] items-center justify-center"><Empty icon={<FileSearch size={24} className="text-slate-300" />}>Select a claim.</Empty></Panel>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function OpenTickets({ jobs, creating, setCreating, onCreated }: { jobs: JobCard[]; creating: boolean; setCreating: (v: boolean) => void; onCreated: () => void }) {
  const [form, setForm] = useState({ vehicle_identifier: '', complaint: '', odometer_km: '' })
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true); setErr(null)
    try {
      await api.openJobCard({ vehicle_identifier: form.vehicle_identifier, complaint: form.complaint, odometer_km: form.odometer_km ? Number(form.odometer_km) : null })
      setForm({ vehicle_identifier: '', complaint: '', odometer_km: '' }); setCreating(false); onCreated()
    } catch (e) { setErr((e as Error).message.replace(/^\d+: /, '')) } finally { setBusy(false) }
  }
  return (
    <Panel title="Open tickets" sub="Waiting for the mechanic's report" icon={<Store size={14} />} tone="sky"
      right={<button className="btn-ghost !py-1.5 text-[12.5px]" onClick={() => setCreating(!creating)}><Plus size={14} /> New ticket</button>}>
      <AnimatePresence initial={false}>
        {creating && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="grid gap-2 px-4 pb-3 md:grid-cols-[1fr_2fr_140px_auto]">
              <input className="field" placeholder="Registration, VIN or customer" value={form.vehicle_identifier} onChange={(e) => setForm({ ...form, vehicle_identifier: e.target.value })} />
              <input className="field" placeholder="Customer's problem" value={form.complaint} onChange={(e) => setForm({ ...form, complaint: e.target.value })} />
              <input className="field num" placeholder="Odometer km" inputMode="numeric" value={form.odometer_km} onChange={(e) => setForm({ ...form, odometer_km: e.target.value.replace(/\D/g, '') })} />
              <button className="btn-primary" disabled={busy || form.vehicle_identifier.length < 3 || form.complaint.length < 3} onClick={save}>{busy ? 'Opening…' : 'Open ticket'}</button>
              {err && <div className="text-[12px] text-bad md:col-span-4">{err}</div>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="-mt-1 flex gap-3 overflow-x-auto px-4 pb-4">
        {!jobs.length && <div className="py-2 text-[12.5px] text-mute">No open tickets. Open one here or ask the service desk agent.</div>}
        {jobs.map((j, i) => (
          <motion.div key={j.job_number} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
            className="w-[250px] shrink-0 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <div className="flex items-center justify-between"><span className="num text-[12.5px] font-semibold">{j.job_number}</span><Pill tone="warn" pulse>With mechanic</Pill></div>
            <div className="mt-1 truncate text-[12px] font-medium text-slate-700">{j.customer_name} · {j.registration_number}</div>
            <div className="truncate text-[11.5px] text-mute">{j.complaint}</div>
          </motion.div>
        ))}
      </div>
    </Panel>
  )
}

const JOURNEY: { label: string; icon: typeof Store }[] = [
  { label: 'Ticket', icon: Store }, { label: 'Mechanic report', icon: Wrench }, { label: 'Agent analysis', icon: Bot },
  { label: 'Showroom', icon: BadgeCheck }, { label: 'Manufacturer', icon: Factory }, { label: 'Reimbursed', icon: IndianRupee },
]

function journey(c: Claim): { at: number; failed: boolean } {
  switch (c.stage) {
    case 'AWAITING_DEALER': case 'INFO_FROM_MECHANIC': return { at: 3, failed: false }
    case 'WITH_MANUFACTURER': case 'INFO_FROM_DEALER': return { at: 4, failed: false }
    case 'REIMBURSED': return { at: 6, failed: false }
    case 'CUSTOMER_PAY': return { at: 3, failed: true }
    case 'REJECTED': return { at: 4, failed: true }
    default: return { at: 1, failed: true }
  }
}

export function ClaimJourney({ claim }: { claim: Claim }) {
  const { at, failed } = journey(claim)
  return (
    <div className="flex items-center">
      {JOURNEY.map((s, i) => {
        const done = i < at, now = i === at && !failed, bad = failed && i === at
        const Icon = s.icon
        return (
          <div key={s.label} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center gap-1.5">
              <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: i * 0.07, ease: EASE }}
                className={clsx('relative flex h-9 w-9 items-center justify-center rounded-full border-2',
                  bad ? 'border-red-300 bg-red-50 text-bad' : done ? 'border-emerald-400 bg-emerald-500 text-white' : now ? 'border-indigo-400 bg-indigo-50 text-cyan' : 'border-slate-200 bg-white text-slate-300')}>
                {now && <motion.span className="absolute inset-0 rounded-full ring-2 ring-indigo-300" animate={{ scale: [1, 1.35], opacity: [0.7, 0] }} transition={{ duration: 1.6, repeat: Infinity }} />}
                {bad ? <XCircle size={16} /> : done ? <CheckCircle2 size={16} /> : <Icon size={15} />}
              </motion.div>
              <span className={clsx('whitespace-nowrap text-[11px] font-medium', bad ? 'text-bad' : done || now ? 'text-ink' : 'text-mute')}>{s.label}</span>
            </div>
            {i < JOURNEY.length - 1 && (
              <div className="relative mx-2 mb-5 h-[3px] flex-1 overflow-hidden rounded-full bg-slate-100">
                <motion.div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500"
                  initial={{ width: 0 }} animate={{ width: i < at ? '100%' : '0%' }} transition={{ duration: 0.6, delay: 0.1 + i * 0.07, ease: EASE }} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

const MECH_JOURNEY = ['Report sent', 'Showroom', 'Warranty decision']

/** The mechanic's view of the journey: report, showroom, and the outcome (who decided is not theirs to see). */
function MechanicJourney({ claim }: { claim: Claim }) {
  const at = ['AWAITING_DEALER', 'INFO_FROM_MECHANIC'].includes(claim.stage) ? 1 : ['WITH_MANUFACTURER', 'INFO_FROM_DEALER'].includes(claim.stage) ? 2 : 3
  const bad = ['CUSTOMER_PAY', 'REJECTED', 'VOIDED'].includes(claim.stage)
  return (
    <div className="flex items-center">
      {MECH_JOURNEY.map((label, i) => {
        const done = i < at, now = i === at && !bad
        return (
          <div key={label} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center gap-1.5">
              <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: i * 0.08, ease: EASE }}
                className={clsx('relative flex h-9 w-9 items-center justify-center rounded-full border-2',
                  done ? 'border-emerald-400 bg-emerald-500 text-white' : now ? 'border-indigo-400 bg-indigo-50 text-cyan' : 'border-slate-200 bg-white text-slate-300')}>
                {now && <motion.span className="absolute inset-0 rounded-full ring-2 ring-indigo-300" animate={{ scale: [1, 1.35], opacity: [0.7, 0] }} transition={{ duration: 1.6, repeat: Infinity }} />}
                {done ? <CheckCircle2 size={16} /> : i === 0 ? <Wrench size={15} /> : i === 1 ? <Store size={15} /> : <BadgeCheck size={15} />}
              </motion.div>
              <span className={clsx('whitespace-nowrap text-[11px] font-medium', done || now ? 'text-ink' : 'text-mute')}>
                {i === 2 && at >= 3 ? claim.status_label ?? label : label}
              </span>
            </div>
            {i < MECH_JOURNEY.length - 1 && (
              <div className="relative mx-2 mb-5 h-[3px] flex-1 overflow-hidden rounded-full bg-slate-100">
                <motion.div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500"
                  initial={{ width: 0 }} animate={{ width: i < at ? '100%' : '0%' }} transition={{ duration: 0.6, delay: 0.1 + i * 0.08, ease: EASE }} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** The mechanic's report checked against the manufacturer's warranty contract. */
function ContractChecks({ checks, contract }: { checks: ClaimCheck[]; contract: WarrantyContract | null }) {
  const passed = checks.filter((x) => x.ok).length
  return (
    <Panel title="Warranty contract checks" sub={contract?.plan ? `${contract.plan}${contract.valid_till ? ` · valid till ${contract.valid_till}` : ''}${contract.km_limit ? ` · ${contract.km_limit.toLocaleString('en-IN')} km` : ''}` : 'Manufacturer warranty terms'}
      icon={<FileSearch size={14} />} tone="ok" right={<Pill tone={passed === checks.length ? 'ok' : 'warn'}>{passed}/{checks.length} passed</Pill>}>
      <div className="grid gap-x-6 gap-y-2 px-4 pb-4 md:grid-cols-2">
        {checks.map((x, i) => (
          <motion.div key={x.check} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="flex gap-2.5">
            {x.ok ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-500" /> : <XCircle size={15} className="mt-0.5 shrink-0 text-red-500" />}
            <div className="min-w-0">
              <div className="text-[12.5px] font-medium text-ink">{x.check}</div>
              <div className="text-[11.5px] leading-snug text-mute">{x.detail}</div>
            </div>
          </motion.div>
        ))}
      </div>
    </Panel>
  )
}

function Fact({ label, value, sub, mono }: { label: string; value: ReactNode; sub?: ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] text-mute">{label}</div>
      <div className={clsx('truncate text-[13.5px] font-medium text-ink', mono && 'num')}>{value ?? '—'}</div>
      {sub && <div className="truncate text-[11.5px] text-slate-500">{sub}</div>}
    </div>
  )
}

type Act = { key: DealerAction | OemAction | 'MECH_ANSWER'; label: string; cls: string; icon: ReactNode; needsNote?: boolean; disabled?: string }

function actionsFor(who: Who, c: Claim): { title: string; sub: string; acts: Act[] } | null {
  if (who === 'showroom' && c.stage === 'AWAITING_DEALER') return {
    title: 'Showroom decision', sub: 'Submit free warranty repairs to the manufacturer; not covered repairs are paid by the customer',
    acts: [
      { key: 'ASK_MECHANIC', label: 'Ask mechanic', cls: 'btn-ghost', icon: <HelpCircle size={15} />, needsNote: true },
      { key: 'CUSTOMER_PAY', label: 'Customer pays', cls: 'btn-bad', icon: <Wallet size={15} /> },
      { key: 'SUBMIT', label: 'Submit to manufacturer', cls: 'btn-ok', icon: <Send size={15} />, needsNote: c.verdict === 'NEED_INFO',
        disabled: c.verdict === 'CUSTOMER_PAY' ? 'Not covered by the warranty terms' : undefined },
    ],
  }
  if (who === 'showroom' && c.stage === 'INFO_FROM_DEALER') return {
    title: 'The manufacturer asked a question', sub: 'Answer it, or ask the mechanic first',
    acts: [
      { key: 'ASK_MECHANIC', label: 'Ask mechanic', cls: 'btn-ghost', icon: <HelpCircle size={15} />, needsNote: true },
      { key: 'ANSWER', label: 'Send answer', cls: 'btn-primary', icon: <Send size={15} />, needsNote: true },
    ],
  }
  if (who === 'mechanic' && c.stage === 'INFO_FROM_MECHANIC') return {
    title: 'The showroom asked you', sub: 'Your answer goes back to the showroom', acts: [
      { key: 'MECH_ANSWER', label: 'Send answer', cls: 'btn-primary', icon: <Send size={15} />, needsNote: true },
    ],
  }
  if (who === 'oem' && c.stage === 'WITH_MANUFACTURER') return {
    title: 'Verification', sub: 'Reimbursing the dealer hands the claim to the supplier recovery agent',
    acts: [
      { key: 'ASK_DEALER', label: 'Ask dealer', cls: 'btn-ghost', icon: <HelpCircle size={15} />, needsNote: true },
      { key: 'REJECT', label: 'Reject', cls: 'btn-bad', icon: <XCircle size={15} />, needsNote: true },
      { key: 'APPROVE', label: 'Verify & reimburse', cls: 'btn-ok', icon: <CheckCircle2 size={15} /> },
    ],
  }
  if (who === 'oem' && c.stage === 'REIMBURSED') return {
    title: 'Need more for supplier recovery?', sub: 'Ask the dealership; the claim comes back here with the answer',
    acts: [{ key: 'ASK_DEALER', label: 'Ask dealer', cls: 'btn-ghost', icon: <HelpCircle size={15} />, needsNote: true }],
  }
  return null
}

function ClaimDetail({ claim, who, onChanged }: { claim: Claim; who: Who; onChanged: () => void }) {
  const { data: detail, refresh } = useData(() => api.claim(claim.claim_number), [claim.claim_number, claim.stage])
  const c = detail ?? claim
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [planner, setPlanner] = useState<'rules' | 'gemini'>(() => (localStorage.getItem('wl.recoveryPlanner') as 'rules' | 'gemini') ?? 'rules')
  const box = actionsFor(who, c)
  const snap = detail?.validation_snapshot ?? {}
  const warranty = snap.customer_warranty

  const run = async (a: Act) => {
    if (a.needsNote && !note.trim()) { setErr(a.key === 'SUBMIT' ? 'The analysis needs more information: write why it is still eligible.' : 'Write the message first.'); return }
    setBusy(a.key); setErr(null)
    try {
      if (a.key === 'MECH_ANSWER') await api.mechanicAnswer(c.claim_number, note)
      else if (who === 'oem') { localStorage.setItem('wl.recoveryPlanner', planner); await api.manufacturerAction(c.claim_number, a.key as OemAction, note, planner) }
      else await api.dealerAction(c.claim_number, a.key as DealerAction, note)
      setNote(''); refresh(); onChanged()
    } catch (e) { setErr((e as Error).message.replace(/^\d+: /, '')) } finally { setBusy(null) }
  }

  return (
    <div className="flex flex-col gap-5">
      <Panel hot={!!box}>
        <div className="flex flex-wrap items-start justify-between gap-4 px-5 pt-5">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="num text-[22px] font-semibold tracking-tight text-ink">{c.claim_number}</span>
              {who === 'mechanic' ? <MechanicStatus claim={c} /> : <StagePill stage={c.stage} />}
            </div>
            <div className="mt-0.5 text-[12.5px] text-mute">{c.part_name ?? c.part_number} on {c.registration_number}{c.job_number && ` · ticket ${c.job_number}`}{who === 'oem' && c.dealership_name && ` · ${c.dealership_name}`}</div>
          </div>
          {who !== 'mechanic' && (
            <div className="text-right">
              <div className="text-[11px] text-mute">Parts {inr(c.part_cost)} + labour {inr(c.labour_cost)}</div>
              <div className="num text-[24px] font-semibold tracking-tight text-ink">{inr(c.claim_amount)}</div>
            </div>
          )}
        </div>
        <div className="px-6 pb-5 pt-6">{who === 'mechanic' ? <MechanicJourney claim={c} /> : <ClaimJourney claim={c} />}</div>
      </Panel>

      {who !== 'mechanic' && <VerdictCard verdict={c.verdict} reasons={c.verdict_reasons} warranty={warranty} />}
      {who !== 'mechanic' && !!detail?.checks?.length && <ContractChecks checks={detail.checks} contract={detail.warranty_contract ?? null} />}

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Vehicle & purchase" icon={<CarFront size={14} />} tone="sky">
          <div className="grid grid-cols-2 gap-3 px-4 pb-4">
            <Fact label="Customer" value={c.customer_name} sub={c.sale_date && `Purchased ${c.sale_date}`} />
            <Fact label="Vehicle" value={c.registration_number} sub={c.vehicle_model} mono />
            <Fact label="VIN" value={c.vin} mono />
            <Fact label="Warranty" value={warranty?.plan_name ?? '—'} sub={warranty?.expiry_date && `until ${warranty.expiry_date}`} />
          </div>
        </Panel>
        <Panel title="Mechanic report" icon={<Wrench size={14} />} tone="warn">
          <div className="grid grid-cols-2 gap-3 px-4 pb-4">
            <Fact label="Customer's problem" value={c.complaint ?? '—'} />
            <Fact label="Mechanic found" value={c.failure_description} sub={c.mechanic_name ?? undefined} />
            <Fact label="Failed part" value={c.part_name ?? c.part_number} sub={c.supplier_name ? `${c.supplier_name} · batch ${c.batch_code}` : c.part_number} />
            <Fact label="Odometer" value={c.odometer_km != null ? `${c.odometer_km.toLocaleString('en-IN')} km` : '—'} sub={c.cause_category?.replace(/_/g, ' ').toLowerCase()} />
          </div>
          {Object.keys(c.part_evidence ?? {}).length > 0 && (
            <div className="mx-4 mb-4 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg bg-amber-50/50 px-3 py-2.5 ring-1 ring-amber-100">
              <div className="col-span-2 text-[10.5px] font-semibold uppercase tracking-wider text-amber-800/70">Part checks for the supplier</div>
              {Object.entries(c.part_evidence).map(([k, v]) => <Fact key={k} label={k.replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase())} value={v} />)}
            </div>
          )}
        </Panel>
      </div>

      {c.info_thread.length > 0 && <InfoThread thread={c.info_thread} sub={who === 'mechanic' ? 'Between you and the showroom' : undefined} />}

      {box && (
        <Panel title={box.title} sub={box.sub} icon={<CheckCircle2 size={14} />} tone="cyan">
          <div className="space-y-3 px-4 pb-4">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="field resize-none"
              placeholder={box.acts.some((a) => a.needsNote) ? 'Message (needed to ask, answer or reject)' : 'Note (optional)'} />
            {who === 'oem' && c.stage === 'WITH_MANUFACTURER' && (
              <div className="flex items-center gap-2 text-[12px] text-mute">
                Supplier recovery planner
                <div className="flex rounded-lg bg-slate-100 p-0.5 font-medium">
                  {(['rules', 'gemini'] as const).map((p) => (
                    <button key={p} onClick={() => setPlanner(p)} className={clsx('rounded-md px-2.5 py-1 transition', planner === p ? 'bg-white text-ink shadow-sm' : 'text-mute')}>
                      {p === 'rules' ? 'Rules (free)' : 'Gemini agent'}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-bad ring-1 ring-red-200">{err}</div>}
            <div className="flex flex-wrap justify-end gap-2">
              {box.acts.map((a) => (
                <button key={a.key} className={a.cls} disabled={!!busy || !!a.disabled} title={a.disabled} onClick={() => run(a)}>
                  {a.icon} {busy === a.key ? 'Saving…' : a.label}
                </button>
              ))}
            </div>
          </div>
        </Panel>
      )}

      {who !== 'mechanic' && !box && (c.dealer_decided_by || c.oem_decided_by) && (
        <Panel>
          <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
            <Fact label="Showroom" value={c.dealer_decided_by ? `${c.stage === 'CUSTOMER_PAY' ? 'Customer pays' : 'Submitted'} · ${c.dealer_decided_by}` : 'Pending'} sub={c.dealer_note ?? undefined} />
            <Fact label="Manufacturer" value={c.oem_decided_by ? `${c.stage === 'REJECTED' ? 'Rejected' : `Reimbursed ${inr(c.reimbursed_amount)}`} · ${c.oem_decided_by}` : 'Pending'} sub={c.oem_note ?? undefined} />
          </div>
        </Panel>
      )}

      {who === 'oem' && c.recovery && ['SUBMITTED_TO_SUPPLIER', 'RECOVERED', 'DISPUTED'].includes(c.recovery.status) && (
        <Panel>
          <div className="grid gap-4 px-5 py-4 sm:grid-cols-3">
            <Fact label="Supplier claim" value={c.recovery.recovery_number} sub={c.recovery.supplier_name ?? undefined} mono />
            <Fact label="Supplier answer" value={{ SUBMITTED_TO_SUPPLIER: 'Waiting for the supplier', RECOVERED: 'Accepted and paid', DISPUTED: 'Disputed' }[c.recovery.status]}
              sub={c.recovery.payment_reference ?? undefined} />
            <Fact label={c.recovery.status === 'DISPUTED' ? 'Reason' : 'Amount'} value={c.recovery.status === 'DISPUTED' ? c.recovery.supplier_note : inr(c.recovery.recoverable_amount)} />
          </div>
        </Panel>
      )}
      {who === 'oem' && c.stage === 'REIMBURSED' && <RecoveryHandoff claim={c.claim_number} />}
    </div>
  )
}

export function VerdictCard({ verdict, reasons, warranty }: { verdict: Verdict | null; reasons: string[]; warranty?: any }) {
  if (!verdict) return null
  const cfg = {
    WARRANTY: { tone: 'border-emerald-200 bg-emerald-50/70', icon: <BadgeCheck size={18} className="text-emerald-600" />, text: 'text-emerald-900',
      say: 'Covered by the manufacturer warranty: free for the customer, eligible to submit for reimbursement.' },
    CUSTOMER_PAY: { tone: 'border-red-200 bg-red-50/70', icon: <Wallet size={18} className="text-bad" />, text: 'text-red-900',
      say: 'Not covered by the warranty terms: a paid repair. It cannot be submitted to the manufacturer.' },
    NEED_INFO: { tone: 'border-amber-200 bg-amber-50/70', icon: <AlertTriangle size={18} className="text-amber-600" />, text: 'text-amber-900',
      say: 'The report is not clear enough to decide. Ask the mechanic, or submit with a note.' },
  }[verdict]
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ ease: EASE }} className={clsx('flex items-start gap-3 rounded-xl border px-4 py-3.5', cfg.tone)}>
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white shadow-sm">{cfg.icon}</span>
      <div className={clsx('min-w-0 text-[12.5px]', cfg.text)}>
        <div className="flex items-center gap-2 text-[13.5px] font-semibold"><Bot size={14} /> Agent analysis: {VERDICT_LABEL[verdict]}</div>
        <div className="mt-0.5">{cfg.say}</div>
        {reasons.length > 0 && <ul className="mt-1.5 list-disc space-y-0.5 pl-4">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
        {warranty?.plan_name && <div className="mt-1.5 text-[11.5px] opacity-80">Contract: {warranty.plan_name}{warranty.expiry_date ? `, valid until ${warranty.expiry_date}` : ''}</div>}
      </div>
    </motion.div>
  )
}

const WHO_LABEL = { showroom: 'Showroom', mechanic: 'Mechanic', manufacturer: 'Manufacturer' } as const
const WHO_DOT = { showroom: 'bg-sky-500', mechanic: 'bg-amber-500', manufacturer: 'bg-violet-500' } as const

export function InfoThread({ thread, sub }: { thread: InfoMessage[]; sub?: string }) {
  return (
    <Panel title="Questions & answers" sub={sub ?? 'Manufacturer → showroom → mechanic and back'} icon={<MessageSquare size={14} />} tone="violet">
      <ol className="relative space-y-3 px-5 pb-4">
        <span className="absolute bottom-6 left-[27px] top-1 w-px bg-slate-200" />
        {thread.map((m, i) => (
          <motion.li key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className="relative flex gap-3">
            <span className={clsx('relative z-10 mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ring-white', WHO_DOT[m.from])} />
            <div className="min-w-0 flex-1">
              <div className="text-[11.5px] text-mute">
                <span className="font-medium text-ink">{WHO_LABEL[m.from]}</span> {m.kind === 'question' ? 'asked' : 'answered'} {WHO_LABEL[m.to].toLowerCase()} · {m.by} · {new Date(m.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
              </div>
              <div className={clsx('mt-0.5 rounded-lg px-3 py-2 text-[12.5px]', m.kind === 'question' ? 'bg-amber-50 text-amber-900' : 'bg-slate-50 text-ink')}>{m.text}</div>
            </div>
          </motion.li>
        ))}
      </ol>
    </Panel>
  )
}
