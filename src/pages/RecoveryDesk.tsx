import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle, Ban, Bot, CheckCircle2, ChevronDown, CircleDollarSign, FileQuestion, Inbox, Play, PlayCircle, Quote, Search,
  ShieldCheck, Sparkles, UserCheck, Undo2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { DECISION_META, DecisionPill, type LiveStep, ReviewPill, StageTrack, stageViews } from '../components/recovery'
import { Count, EASE, Empty, Kpi, Panel, Pill, Stagger } from '../components/ui'
import { type QueueClaim, type RecoveryDecision, type RecoveryQueue, api, inr } from '../lib/api'
import { useData, useLiveEvents } from '../lib/hooks'

type Planner = 'gemini' | 'rules'
const PLANNER_KEY = 'wl.recoveryPlanner'

const TOOL_LABEL: Record<string, string> = {
  get_claim: 'Read the claim',
  get_vehicle_history: 'Vehicle build record and history',
  check_recovery_history: 'Check earlier recoveries',
  find_supplier: 'Find the part supplier',
  check_supplier_contract: 'Check the supplier contract',
  submit_decision: 'Submit decision',
}

export default function RecoveryDesk() {
  const queue = useData(api.recoveryQueue, [])
  const { events } = useLiveEvents(200)
  const [planner, setPlanner] = useState<Planner>(() => (localStorage.getItem(PLANNER_KEY) as Planner) || 'gemini')
  const [selected, setSelected] = useState<string | null>(null)
  const [running, setRunning] = useState<Record<string, number>>({}) // claim -> last event id seen when the run started
  const [fresh, setFresh] = useState<string | null>(null) // claim whose decision just arrived (staggered reveal)
  const [error, setError] = useState<string | null>(null)
  const [lookup, setLookup] = useState('')
  const lastEventId = useRef(0)
  lastEventId.current = events[0]?.id ?? lastEventId.current

  useEffect(() => { localStorage.setItem(PLANNER_KEY, planner) }, [planner])

  const rows: QueueClaim[] = useMemo(() => {
    const q: RecoveryQueue | null = queue.data
    if (!q) return []
    const orphans = q.unmatched_decisions.map((d) => ({
      claim_id: d.claim_id, source: '—', vehicle_id: '—', vehicle_model: '', part_number: null, note: 'No claim with this ID exists.',
      failure_date: '', claim_amount: 0, decision: d,
    }))
    return [...q.claims, ...orphans]
  }, [queue.data])

  useEffect(() => { if (!selected && rows.length) setSelected(rows[0].claim_id) }, [rows, selected])

  const current = rows.find((r) => r.claim_id === selected) ?? null

  // Live stage events for each running claim (published by the agent over the dashboard stream).
  const liveFor = (claim: string): LiveStep[] => {
    const since = running[claim]
    if (since == null) return []
    return events
      .filter((e) => e.id > since && e.event_type === 'RECOVERY_STAGE' && e.payload?.claim_ref === claim)
      .reverse()
      .map((e) => ({ stage: String(e.payload?.stage ?? ''), summary: String(e.payload?.summary ?? '') }))
  }

  const run = async (claim: string) => {
    setError(null)
    setRunning((r) => ({ ...r, [claim]: lastEventId.current }))
    try {
      await api.recoveryRun(claim, planner)
      setFresh(claim)
    } catch (e) {
      setError(friendly((e as Error).message))
    } finally {
      await queue.refresh()
      setRunning((r) => { const c = { ...r }; delete c[claim]; return c })
    }
  }

  const runAll = async () => {
    const todo = rows.filter((r) => !r.decision && r.vehicle_id !== '—').map((r) => r.claim_id)
    const pool = [...todo]
    const worker = async () => { while (pool.length) await run(pool.shift()!) }
    await Promise.all([worker(), worker(), worker()])
  }

  const runById = async () => {
    const id = lookup.trim().toUpperCase()
    if (!id) return
    setSelected(id)
    setLookup('')
    await run(id)
  }

  const decided = rows.filter((r) => r.decision?.decision)
  const recover = decided.filter((r) => r.decision!.decision === 'RECOVER')
  const pendingReview = decided.filter((r) => r.decision!.review_status === 'PENDING')
  const notRun = rows.filter((r) => !r.decision && r.vehicle_id !== '—').length

  return (
    <div className="flex flex-col gap-5">
      <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <Kpi icon={<Inbox size={15} />} label="Claims in queue" value={rows.filter((r) => r.vehicle_id !== '—').length} foot={`${notRun} not checked yet`} />
        <Kpi icon={<CircleDollarSign size={15} />} label="Recoverable" value={recover.reduce((a, r) => a + (r.decision!.amount ?? 0), 0)} prefix="₹" foot={`${recover.length} claims to recover`} tone="ok" />
        <Kpi icon={<Ban size={15} />} label="Not eligible" value={decided.filter((r) => r.decision!.decision === 'NO_RECOVERY').length} foot="outside window, fault, in-house, duplicate" tone="bad" />
        <Kpi icon={<FileQuestion size={15} />} label="Needs information" value={decided.filter((r) => r.decision!.decision === 'NEEDS_INFO').length} foot="part unclear or no contract" tone="warn" />
        <Kpi icon={<UserCheck size={15} />} label="Awaiting your review" value={pendingReview.length} foot="nothing is sent before a person confirms" tone="violet" />
      </Stagger>

      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-lg border border-line bg-white p-0.5 shadow-sm">
          {(['gemini', 'rules'] as Planner[]).map((p) => (
            <button key={p} onClick={() => setPlanner(p)} className="relative rounded-md px-3 py-1.5 text-[12.5px] font-medium">
              {planner === p && <motion.span layoutId="planner" className="absolute inset-0 rounded-md bg-indigo-50 ring-1 ring-inset ring-indigo-200" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              <span className={clsx('relative flex items-center gap-1.5', planner === p ? 'text-indigo-800' : 'text-slate-500')}>
                {p === 'gemini' ? <><Sparkles size={13} /> Gemini agent</> : <><Bot size={13} /> Rules only</>}
              </span>
            </button>
          ))}
        </div>
        <span className="text-[12px] text-mute">{planner === 'gemini' ? 'Gemini reads the note and plans the steps · about ₹0.14 per claim' : 'Deterministic keyword rules · no AI cost'}</span>
        <div className="ml-auto flex items-center gap-2">
          <form onSubmit={(e) => { e.preventDefault(); runById() }} className="flex items-center gap-2 rounded-lg border border-line bg-white px-2.5 py-1.5 shadow-sm">
            <Search size={14} className="text-slate-400" />
            <input value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="Run on claim ID…" className="w-32 bg-transparent text-[12.5px] outline-none placeholder:text-slate-400" />
          </form>
          <button className="btn-primary" onClick={runAll} disabled={!notRun || Object.keys(running).length > 0}>
            <PlayCircle size={15} /> Check all ({notRun})
          </button>
        </div>
      </div>

      <AnimatePresence>
        {error && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">
            <AlertCircle size={15} /> {error}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(320px,380px)_minmax(0,1fr)]">
        <Panel title="Claims queue" tone="sky" icon={<Inbox size={14} />} sub="Dealer and voice claims, filed" className="xl:sticky xl:top-0">
          <div className="max-h-[calc(100vh-330px)] min-h-[300px] space-y-1.5 overflow-y-auto px-3 pb-3">
            {queue.error && <div className="px-2 text-[12.5px] text-bad">{queue.error}</div>}
            {rows.map((r) => (
              <QueueRow key={r.claim_id} r={r} active={r.claim_id === selected} running={r.claim_id in running} onClick={() => setSelected(r.claim_id)} />
            ))}
            {!rows.length && !queue.error && <Empty>Loading claims…</Empty>}
          </div>
        </Panel>

        <AnimatePresence mode="wait">
          {selected && (
            <motion.div key={selected} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25, ease: EASE }}>
              <Detail
                claimId={selected}
                row={current}
                running={selected in running}
                live={liveFor(selected)}
                fresh={fresh === selected}
                onRun={() => run(selected)}
                onReviewed={() => queue.refresh()}
                onError={(m) => setError(friendly(m))}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function friendly(msg: string) {
  if (msg.startsWith('401') || msg.startsWith('403')) return 'Enter the manager access code (top right) to run the agent or review decisions.'
  return msg
}

function QueueRow({ r, active, running, onClick }: { r: QueueClaim; active: boolean; running: boolean; onClick: () => void }) {
  const d = r.decision
  return (
    <button onClick={onClick}
      className={clsx('relative w-full rounded-lg border px-3 py-2.5 text-left transition-colors duration-150',
        active ? 'border-indigo-200 bg-indigo-50/60' : 'border-transparent hover:border-line hover:bg-slate-50')}>
      {active && <motion.span layoutId="queue-active" className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-cyan" />}
      <div className="flex items-center justify-between gap-2">
        <span className="num text-[13px] font-semibold text-ink">{r.claim_id}</span>
        <DecisionPill d={d} running={running} />
      </div>
      <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-mute">
        <span className="num">{r.vehicle_id}</span>
        {r.part_number && <><span>·</span><span className="num">{r.part_number}</span></>}
        {d?.amount != null && <span className="ml-auto num font-medium text-emerald-700">{inr(d.amount)}</span>}
      </div>
      <div className="mt-1 line-clamp-1 text-[12px] text-slate-600">{r.note}</div>
    </button>
  )
}

function Detail({ claimId, row, running, live, fresh, onRun, onReviewed, onError }: {
  claimId: string; row: QueueClaim | null; running: boolean; live: LiveStep[]; fresh: boolean
  onRun: () => void; onReviewed: () => void; onError: (m: string) => void
}) {
  const d = row?.decision ?? null
  const views = stageViews(d, live, running)
  return (
    <div className="flex flex-col gap-5">
      {/* claim header */}
      <Panel>
        <div className="flex flex-wrap items-start gap-x-8 gap-y-3 p-4">
          <div>
            <div className="label">Claim</div>
            <div className="num mt-0.5 text-xl font-semibold">{claimId}</div>
          </div>
          {row && row.vehicle_id !== '—' && (
            <>
              <Field label="Vehicle" value={row.vehicle_id} sub={row.vehicle_model} mono />
              <Field label="Failure date" value={row.failure_date} mono />
              <Field label="Part on claim" value={row.part_number ?? 'not given'} mono muted={!row.part_number} />
              <Field label="Claim value" value={inr(row.claim_amount)} mono />
              <Field label="Source" value={row.source === 'VOICE' ? 'Voice agent' : 'Dealer portal'} />
            </>
          )}
          <button className="btn-ghost ml-auto" onClick={onRun} disabled={running || (!!d?.review_status && d.review_status !== 'PENDING')}>
            <Play size={14} /> {d ? 'Run again' : 'Run agent'}
          </button>
        </div>
        {row?.note && (
          <div className="mx-4 mb-4 flex gap-2.5 rounded-lg bg-slate-50 px-3.5 py-3 text-[13px] leading-relaxed text-slate-700">
            <Quote size={15} className="mt-0.5 shrink-0 text-slate-400" />
            <div><span className="mr-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">Mechanic note</span>{row.note}</div>
          </div>
        )}
      </Panel>

      {/* pipeline */}
      <Panel title="Agent pipeline" tone="cyan" icon={<Bot size={14} />} sub={running ? 'The agent is working through the stages' : d ? `Decided by ${d.planner === 'rules' ? 'rules' : d.planner} in ${((d.latency_ms ?? 0) / 1000).toFixed(1)} s` : 'Run the agent to check this claim'}
        right={running ? <Pill tone="cyan" pulse>Running</Pill> : d?.planner && d.planner !== 'rules' ? <Pill tone="violet"><Sparkles size={11} /> {d.model_calls} model calls · ₹{d.cost_inr.toFixed(2)}</Pill> : null}>
        <div className="px-4 pb-5 pt-1">
          <StageTrack views={views} reveal={fresh ? 0.28 : 0.06} key={`${d?.id ?? 'none'}-${running}`} />
        </div>
      </Panel>

      <AnimatePresence mode="wait">
        {d?.decision && !running && (
          <motion.div key={d.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: fresh ? 1.3 : 0.1, duration: 0.4, ease: EASE }}
            className="grid gap-5 2xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <DecisionCard d={d} />
            <ReviewCard d={d} onReviewed={onReviewed} onError={onError} />
          </motion.div>
        )}
        {d?.status === 'FAILED' && !running && (
          <motion.div key="failed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-xl border border-red-200 bg-red-50 p-4 text-[13px] text-red-700">
            The agent stopped without a decision: {d.error}
          </motion.div>
        )}
      </AnimatePresence>

      {d && !running && d.steps.length > 0 && <Trace d={d} />}
    </div>
  )
}

function Field({ label, value, sub, mono, muted }: { label: string; value: string; sub?: string; mono?: boolean; muted?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="label">{label}</div>
      <div className={clsx('mt-0.5 text-[14px] font-medium', mono && 'num', muted && 'text-slate-400')}>{value}</div>
      {sub && <div className="text-[11.5px] text-mute">{sub}</div>}
    </div>
  )
}

function DecisionCard({ d }: { d: RecoveryDecision }) {
  const m = DECISION_META[d.decision!]
  const accent = { ok: 'border-l-emerald-500', bad: 'border-l-red-500', warn: 'border-l-amber-500' }[m.tone as 'ok' | 'bad' | 'warn']
  return (
    <div className={clsx('glass rounded-xl border-l-4 p-5', accent)}>
      <div className="flex items-center justify-between gap-3">
        <div className="label">Agent decision</div>
        <Pill tone="mute" className="num">{d.reason_code}</Pill>
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <div className={clsx('text-[22px] font-semibold tracking-tight', { ok: 'text-emerald-700', bad: 'text-red-700', warn: 'text-amber-700' }[m.tone as 'ok' | 'bad' | 'warn'])}>{m.label}</div>
        {d.amount != null && <div className="text-[22px] font-semibold"><Count value={d.amount} prefix="₹" /></div>}
      </div>
      <div className="mt-1 text-[13px] text-slate-600">{d.reason_text}</div>
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-[13px]">
        <div><div className="label">Failed part</div><div className="num mt-0.5 font-medium">{d.part_number ?? '—'}</div></div>
        <div><div className="label">Supplier</div><div className="mt-0.5 font-medium">{d.supplier ?? '—'}</div></div>
      </div>
      {d.explanation && <p className="mt-4 text-[13px] leading-relaxed text-slate-700">{d.explanation}</p>}
      <div className="mt-4 flex items-center gap-1.5 text-[11.5px] text-emerald-700">
        <ShieldCheck size={13} /> {d.grounding_errors.length ? `${d.grounding_errors.length} grounding warnings` : 'Every value checked against tool results'}
      </div>
    </div>
  )
}

function ReviewCard({ d, onReviewed, onError }: { d: RecoveryDecision; onReviewed: () => void; onError: (m: string) => void }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const act = async (action: 'CONFIRM' | 'OVERRIDE') => {
    setBusy(true)
    try { await api.recoveryReview(d.id, action, note); onReviewed() } catch (e) { onError((e as Error).message) } finally { setBusy(false) }
  }
  if (d.review_status && d.review_status !== 'PENDING') {
    const ok = d.review_status === 'CONFIRMED'
    return (
      <div className="glass flex flex-col rounded-xl p-5">
        <div className="flex items-center justify-between"><div className="label">Human review</div><ReviewPill d={d} /></div>
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}
          className={clsx('mt-4 flex h-11 w-11 items-center justify-center rounded-full', ok ? 'bg-emerald-50 text-emerald-600' : 'bg-violet-50 text-violet-600')}>
          {ok ? <CheckCircle2 size={22} /> : <Undo2 size={20} />}
        </motion.div>
        <div className="mt-3 text-[15px] font-semibold">
          {ok ? (d.decision === 'RECOVER' ? 'Confirmed and sent to the supplier' : 'Decision confirmed') : 'Decision overridden'}
        </div>
        <div className="mt-1 text-[12.5px] text-mute">by {d.reviewed_by}{d.reviewed_at ? ` · ${new Date(d.reviewed_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}</div>
        {d.review_note && <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[12.5px] text-slate-700">{d.review_note}</div>}
      </div>
    )
  }
  return (
    <div className="glass flex flex-col rounded-xl p-5">
      <div className="flex items-center justify-between"><div className="label">Human review</div><Pill tone="warn" pulse>Your decision</Pill></div>
      <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
        {d.decision === 'RECOVER'
          ? `Confirming sends a recovery claim of ${inr(d.amount)} to ${d.supplier}. Nothing has been sent yet.`
          : 'Confirm the agent\'s finding, or override it with a note for the audit trail.'}
      </p>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Note (optional)" className="field mt-3 resize-none" />
      <div className="mt-3 flex gap-2">
        <button className="btn-ok flex-1" disabled={busy} onClick={() => act('CONFIRM')}>
          <CheckCircle2 size={15} /> {d.decision === 'RECOVER' ? 'Confirm & send' : 'Confirm'}
        </button>
        <button className="btn-bad flex-1" disabled={busy} onClick={() => act('OVERRIDE')}><Undo2 size={15} /> Override</button>
      </div>
    </div>
  )
}

function Trace({ d }: { d: RecoveryDecision }) {
  const [open, setOpen] = useState<number | null>(null)
  const steps = d.steps.filter((s) => s.tool !== 'submit_decision')
  return (
    <Panel title="Agent trace" tone="violet" icon={<Search size={14} />} sub={`${steps.length} tool calls · every fact came from the database`}>
      <ol className="px-4 pb-4">
        {steps.map((s, i) => (
          <li key={i} className="border-t border-line first:border-t-0">
            <button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center gap-3 py-2.5 text-left">
              <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] text-slate-600">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[13px] font-medium">{TOOL_LABEL[s.tool] ?? s.tool}<span className="text-[11px] font-normal text-slate-400">{s.stage}</span></div>
                <div className="truncate text-[12px] text-mute">{s.summary}</div>
              </div>
              <span className="num text-[11px] text-slate-400">{s.tool_ms} ms</span>
              <ChevronDown size={15} className={clsx('text-slate-400 transition-transform', open === i && 'rotate-180')} />
            </button>
            <AnimatePresence initial={false}>
              {open === i && (
                <motion.pre initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
                  className="num mb-3 overflow-hidden rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-700">
                  {JSON.stringify({ args: s.args, result: s.result }, null, 2)}
                </motion.pre>
              )}
            </AnimatePresence>
          </li>
        ))}
      </ol>
    </Panel>
  )
}
