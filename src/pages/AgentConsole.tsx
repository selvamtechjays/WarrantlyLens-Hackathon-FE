import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowUpRight, BadgeCheck, BarChart3, Bot, Building2, CarFront, CheckCircle2, ClipboardList, Cpu, Factory, FileCheck2, FileSignature, HelpCircle,
  History, Languages, Layers, MessageSquare, Mic, MicOff, Network, Play, Radio, RotateCcw, ScanLine, Search, Send, ShieldAlert, ShieldCheck, Square,
  UserRound, Warehouse, Wrench, XCircle, Zap,
} from 'lucide-react'
import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel, Pill, Waveform } from '../components/ui'
import { type AgentKind, type ClaimDraft, type JobCard, type ManufacturerDraft, type ShowroomDraft, auth, inr } from '../lib/api'
import {
  MANUFACTURER_PROCESS_REPLAY, MANUFACTURER_REPLAY, MECHANIC_INFO_REPLAY, type ReplayScript, SHOWROOM_REPLAY, SHOWROOM_REVIEW_REPLAY, mechanicReplay,
} from '../voice/replayScript'
import { type FiledClaim, type Line, type Phase, type ToolStep, useVoiceAgent } from '../voice/useVoiceAgent'
import { VerdictCard } from './ClaimDesk'

const AICore = lazy(() => import('../three/AICore'))

const PHASE_COPY: Record<Phase, { label: string; sub: string; tone: string; dot: string }> = {
  idle: { label: 'Ready', sub: 'Start a live session or the free demo replay', tone: 'text-white', dot: 'bg-slate-400' },
  connecting: { label: 'Connecting', sub: 'Opening a Gemini Live channel', tone: 'text-sky-200', dot: 'bg-sky-400' },
  listening: { label: 'Listening', sub: 'Speak naturally: Tamil, Hindi, English or a mix', tone: 'text-indigo-100', dot: 'bg-emerald-400' },
  thinking: { label: 'Checking', sub: 'The agent is calling its tools', tone: 'text-violet-200', dot: 'bg-violet-400' },
  speaking: { label: 'Speaking', sub: 'The agent is replying', tone: 'text-fuchsia-200', dot: 'bg-fuchsia-400' },
  ended: { label: 'Session ended', sub: 'Every action is in the audit trail', tone: 'text-white', dot: 'bg-slate-400' },
  error: { label: 'Something went wrong', sub: 'See the conversation for details', tone: 'text-red-200', dot: 'bg-red-400' },
}

const KIND_META: Record<AgentKind, { title: string; sub: string; icon: typeof Wrench; tone: string; channel: string; sample: string; hint: string }> = {
  showroom: { title: 'Service desk agent', sub: 'books cars, opens claim tickets, reviews reports and submits claims', icon: ClipboardList,
    tone: 'from-sky-500 to-indigo-500', channel: 'Service desk channel', sample: '“Customer Selvam booked the Aurora Sedan, blue colour”',
    hint: 'The advisor tells the agent what the customer says; the agent checks the history and writes the record.' },
  mechanic: { title: 'Workshop agent', sub: 'reports failures and answers the showroom', icon: Wrench, tone: 'from-amber-400 to-orange-500',
    channel: 'Workshop channel', sample: '“Starter motor replace pannen, odometer 42,000… illa, 43,000”',
    hint: 'Mechanics speak the way they talk at the bay, mixing languages and correcting themselves.' },
  manufacturer: { title: 'Warranty operations agent', sub: 'verifies dealer claims, reimburses, recovers from suppliers', icon: Factory,
    tone: 'from-violet-500 to-fuchsia-500', channel: 'Operations channel', sample: '“Any dealer claims to verify?”',
    hint: 'The manager runs the process by voice: verify the claim, reimburse the dealer, trace the supplier, check the contract, recover.' },
}

function scriptsFor(kind: AgentKind, job?: JobCard | null): ReplayScript[] {
  if (kind === 'showroom') return [SHOWROOM_REPLAY, SHOWROOM_REVIEW_REPLAY]
  if (kind === 'manufacturer') return [MANUFACTURER_PROCESS_REPLAY, MANUFACTURER_REPLAY]
  const diag = job && job.status === 'OPEN' ? mechanicReplay(job.registration_number) : null
  return [...(diag ? [diag] : []), MECHANIC_INFO_REPLAY]
}

/** One voice desk for the three agents: showroom advisor, mechanic and manufacturer. */
export default function AgentConsole({ kind, job, onDone, className }: {
  kind: AgentKind; job?: JobCard | null; onDone?: () => void; className?: string
}) {
  const agent = useVoiceAgent()
  const user = auth.get()?.user
  const active = !['idle', 'ended', 'error'].includes(agent.phase)
  const copy = PHASE_COPY[agent.phase]
  const lastLatency = agent.latencies[agent.latencies.length - 1]
  const avgLatency = agent.latencies.length ? agent.latencies.reduce((a, b) => a + b, 0) / agent.latencies.length : null
  const scripts = scriptsFor(kind, job)
  const [scriptIdx, setScriptIdx] = useState(0)
  const script = scripts[Math.min(scriptIdx, scripts.length - 1)]
  const isShowroom = kind === 'showroom'
  const meta = KIND_META[kind]
  const diagnosing = kind === 'mechanic' && job?.status === 'OPEN'
  useEffect(() => { setScriptIdx(0) }, [kind, job?.job_number])

  useEffect(() => { if (agent.filed) onDone?.() }, [agent.filed]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={clsx('flex flex-col gap-5', className ?? 'xl:h-[calc(100vh-112px)] xl:min-h-[700px]')}>
      {/* ------------------------------------------------ session bar */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glass flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className={clsx('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-white shadow-sm', meta.tone)}>
            <meta.icon size={17} />
          </span>
          <div className="min-w-0">
            <div className="truncate text-[13.5px] font-semibold text-ink">
              {diagnosing && job ? `Reporting ${job.job_number} · ${job.registration_number}` : meta.title}
            </div>
            <div className="truncate text-[12px] text-mute">
              {diagnosing && job ? `${job.model} · ${job.customer_name} · “${job.complaint}”` : `${user?.name ?? ''} · ${meta.sub}`}
            </div>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {!active ? (
            <>
              {scripts.length > 1 && (
                <select value={scriptIdx} onChange={(e) => setScriptIdx(Number(e.target.value))} className="field !w-auto !py-1.5 text-[12.5px]">
                  {scripts.map((sc, i) => <option key={sc.title} value={i}>{sc.title}</option>)}
                </select>
              )}
              <button className="btn-ghost" disabled={!script} onClick={() => script && agent.startReplay(script, kind, diagnosing && script !== MECHANIC_INFO_REPLAY ? job?.job_number : undefined)}
                title={script ? `${script.title}. Runs the real backend tools with a scripted speaker; no Gemini credits used.` : 'No demo script'}>
                <Play size={15} /> Demo replay <span className="rounded bg-emerald-50 px-1.5 text-[10.5px] font-medium text-emerald-700">free</span>
              </button>
              <button className="btn-primary bg-gradient-to-r from-indigo-600 to-violet-600" onClick={() => agent.startLive(kind, diagnosing ? job?.job_number : undefined)}>
                <Radio size={15} /> Start live voice
              </button>
            </>
          ) : (
            <>
              {agent.mode === 'live' && (
                <>
                  <button className="btn-ghost" onClick={agent.toggleMute}>{agent.muted ? <MicOff size={15} /> : <Mic size={15} />}{agent.muted ? 'Unmute' : 'Mute'}</button>
                </>
              )}
              <button className="btn-bad" onClick={agent.stop}><Square size={13} /> End session</button>
            </>
          )}
        </div>
      </motion.div>

      <div className="grid min-h-0 flex-1 gap-5 xl:grid-cols-3">
        {/* ------------------------------------------------ voice stage */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
          className="stage relative flex min-h-[540px] flex-col overflow-hidden rounded-xl shadow-lg shadow-indigo-950/20">
          <div className="flex items-center justify-between px-4 pt-4">
            <div className="flex items-center gap-2 text-[12px] text-slate-300">
              <span className={clsx('h-2 w-2 rounded-full', copy.dot, active && 'animate-pulse')} />
              {agent.mode === 'live' && active ? 'Gemini Live · asia-south1' : agent.mode === 'replay' && active ? 'Demo replay · real backend tools' : meta.channel}
            </div>
            {agent.draft?.spoken_language && <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-indigo-100">{agent.draft.spoken_language}</span>}
          </div>

          <div className="relative min-h-0 flex-1">
            <div className="absolute inset-0">
              <Suspense fallback={null}><AICore phase={agent.phase} levels={agent.levels} /></Suspense>
            </div>
          </div>

          <div className="px-5 text-center">
            <AnimatePresence mode="wait">
              <motion.div key={agent.phase} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }}
                className={clsx('text-[22px] font-semibold tracking-tight', copy.tone)}>
                {copy.label}
              </motion.div>
            </AnimatePresence>
            <div className="mt-0.5 text-[12.5px] text-slate-400">{copy.sub}</div>
          </div>
          <div className="px-5 pt-3"><Waveform levels={agent.levels} height={40} /></div>

          <div className="mt-3 grid grid-cols-3 border-t border-white/10 bg-black/15">
            {agent.mode === 'live' ? (
              <>
                <StageStat label="First reply" value={lastLatency != null ? `${(lastLatency / 1000).toFixed(2)} s` : '—'} hot={lastLatency != null && lastLatency < 1000} />
                <StageStat label="Avg reply" value={avgLatency != null ? `${(avgLatency / 1000).toFixed(2)} s` : '—'} />
              </>
            ) : isShowroom ? (
              <>
                <StageStat label="Recorded" value={String((agent.draft as ShowroomDraft | null)?.history?.length ?? 0)} />
                <StageStat label="Vehicle" value={(agent.draft as ShowroomDraft | null)?.vehicle?.registration_number ?? '—'} />
              </>
            ) : kind === 'manufacturer' ? (
              <>
                <StageStat label="Recorded" value={String((agent.draft as ManufacturerDraft | null)?.history?.length ?? 0)} />
                <StageStat label="Claim" value={(agent.draft as ManufacturerDraft | null)?.claim?.claim_number ?? (agent.draft as ManufacturerDraft | null)?.recovery?.claim_number ?? '—'} />
              </>
            ) : (
              <>
                <StageStat label="Corrections" value={String(agent.draft?.corrections?.length ?? 0)} />
                <StageStat label="Confidence" value={agent.draft?.extraction_confidence != null ? `${Math.round(agent.draft.extraction_confidence * 100)}%` : '—'} />
              </>
            )}
            <StageStat label="Tool calls" value={String(agent.tools.length)} />
          </div>
          {agent.mode === 'live' && active && <div className="border-t border-white/10 bg-black/20 px-4 py-3"><TextSend onSend={agent.sendText} /></div>}
          {(agent.phase === 'ended' || agent.phase === 'error') && (
            <div className="absolute right-4 top-12 flex items-center gap-1.5 text-[11px] text-slate-400"><RotateCcw size={11} /> start again any time</div>
          )}
        </motion.div>

        {/* ------------------------------------------------ conversation */}
        <Panel title="Conversation" icon={<Languages size={14} />} tone="sky" sub="Live transcript, any language" delay={0.1}
          className="flex h-[480px] min-h-0 flex-col xl:h-auto"
          right={agent.mode === 'replay' && active ? <Pill tone="violet">Demo replay</Pill> : active ? <Pill tone="ok" pulse>Live</Pill> : null}>
          <Transcript lines={agent.lines} kind={kind} />
        </Panel>

        {/* ------------------------------------------------ record, actions */}
        <div className="flex min-h-0 flex-col gap-5 xl:overflow-y-auto xl:pr-1">
          {isShowroom ? <ShowroomCard draft={agent.draft as ShowroomDraft | null} />
            : kind === 'manufacturer' ? <ManufacturerCard draft={agent.draft as ManufacturerDraft | null} />
            : <><ClaimHologram draft={agent.draft} filed={agent.filed} /><InfoCard draft={agent.draft} /></>}
          <SubmitBar kind={kind} draft={agent.draft} show={agent.mode === 'replay' ? agent.awaitingSubmit : active && readyToSubmit(agent.draft)} onSubmit={agent.submit} />
          <Panel title="Agent actions" icon={<Cpu size={14} />} tone="violet" sub="Every tool the agent called" delay={0.2} className="flex min-h-[220px] flex-col xl:flex-1">
            <ActionTimeline tools={agent.tools} />
          </Panel>
        </div>
      </div>

      <FiledOverlay filed={agent.filed} />
    </div>
  )
}

function StageStat({ label, value, hot }: { label: string; value: string; hot?: boolean }) {
  return (
    <div className="border-r border-white/10 px-4 py-3 text-center last:border-r-0">
      <div className="text-[10.5px] font-medium uppercase tracking-wider text-slate-400">{label}</div>
      <div className={clsx('num mt-0.5 text-[15px] font-semibold', hot ? 'text-emerald-300' : 'text-white')}>{value}</div>
    </div>
  )
}

function TextSend({ onSend }: { onSend: (t: string) => void }) {
  const [t, setT] = useState('')
  return (
    <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (t.trim()) onSend(t); setT('') }}>
      <input value={t} onChange={(e) => setT(e.target.value)} placeholder="Or type to the agent…"
        className="flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-300/50" />
      <button className="btn-primary !px-3" type="submit"><Send size={14} /></button>
    </form>
  )
}

function Transcript({ lines, kind }: { lines: Line[]; kind: AgentKind }) {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [lines])
  if (!lines.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 pb-6 text-center">
        <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-50 to-indigo-50 ring-1 ring-indigo-100">
          <motion.span className="absolute inset-0 rounded-2xl ring-2 ring-indigo-200" animate={{ scale: [1, 1.15], opacity: [0.6, 0] }} transition={{ duration: 1.8, repeat: Infinity }} />
          <Mic className="text-indigo-500" size={24} />
        </div>
        <div>
          <div className="text-[14px] font-semibold text-ink">The conversation appears here</div>
          <div className="mt-1 text-[12.5px] leading-relaxed text-slate-500">
            {KIND_META[kind].hint}
          </div>
        </div>
        <div className="rounded-xl bg-slate-50 px-4 py-3 text-[12.5px] italic text-slate-600 ring-1 ring-slate-200/70">
          {KIND_META[kind].sample}
        </div>
      </div>
    )
  }
  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-4">
      <AnimatePresence initial={false}>
        {lines.map((l) => (
          <motion.div key={l.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}
            className={clsx('flex', l.role === 'mechanic' ? 'justify-end' : 'justify-start', l.role === 'system' && 'justify-center')}>
            {l.role === 'system' ? (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-[11.5px] text-amber-800 ring-1 ring-amber-200">{l.text}</span>
            ) : (
              <div className={clsx('flex max-w-[86%] gap-2', l.role === 'mechanic' && 'flex-row-reverse')}>
                <span className={clsx('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white',
                  l.role === 'mechanic' ? 'bg-gradient-to-br from-sky-500 to-cyan-500' : 'bg-gradient-to-br from-indigo-500 to-violet-500')}>
                  {l.role === 'mechanic' ? (kind === 'mechanic' ? <Wrench size={13} /> : <UserRound size={13} />) : <Bot size={13} />}
                </span>
                <div className={clsx('rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed',
                  l.role === 'mechanic' ? 'rounded-tr-sm bg-gradient-to-br from-indigo-600 to-violet-600 text-white' : 'rounded-tl-sm bg-slate-100 text-slate-800')}>
                  {l.text}
                  {!l.final && <span className="ml-1.5 inline-flex gap-0.5 align-middle">{[0, 1, 2].map((i) => <motion.span key={i} className="h-1 w-1 rounded-full bg-current" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }} />)}</span>}
                </div>
              </div>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
      <div ref={end} />
    </div>
  )
}

const FIELDS: { key: keyof ClaimDraft; label: string; sub?: keyof ClaimDraft; corrKey?: string; fmt?: (v: any) => string }[] = [
  { key: 'job_number', label: 'Job card' },
  { key: 'registration_number', label: 'Vehicle', sub: 'vehicle_model', corrKey: 'vehicle_identifier' },
  { key: 'part_name', label: 'Part', sub: 'part_number', corrKey: 'part_description' },
  { key: 'odometer_km', label: 'Odometer', corrKey: 'odometer_km', fmt: (v) => `${Number(v).toLocaleString('en-IN')} km` },
  { key: 'failure_description', label: 'Cause', sub: 'cause_category', corrKey: 'failure_description' },
]

const STAGES = ['Capture', 'Validate', 'Read-back', 'Confirm', 'Sent']

function stageIndex(d: ClaimDraft | null, filed: FiledClaim | null) {
  if (filed) return 4
  if (!d) return -1
  if (d.status === 'AWAITING_CONFIRMATION') return 2
  if (d.status === 'SUBMITTED') return 4
  const any = d.registration_number || d.part_name || d.odometer_km
  if (!any) return -1
  return d.missing_fields?.length ? 0 : 1
}

function ClaimHologram({ draft, filed }: { draft: ClaimDraft | null; filed: FiledClaim | null }) {
  const stage = stageIndex(draft, filed)
  const blocked = draft?.status === 'BLOCKED_DUPLICATE'
  return (
    <Panel title="Failure report" icon={<ScanLine size={14} />} tone="ok" sub="Filled in as the mechanic speaks" hot={stage >= 2}
      right={blocked ? <Pill tone="bad">Duplicate blocked</Pill> : filed?.kind === 'CLAIM' ? <Pill tone={filed.review ? 'warn' : 'ok'}>Report sent to showroom</Pill> : stage >= 0 ? <Pill tone="cyan" pulse>Capturing</Pill> : <Pill tone="mute">Empty</Pill>}>
      <div className="px-4 pb-4">
        {/* pipeline */}
        <div className="mb-4 flex items-center">
          {STAGES.map((s, i) => (
            <div key={s} className="flex flex-1 items-center last:flex-none">
              <div className="flex flex-col items-center gap-1">
                <motion.div animate={{ scale: i === stage ? [1, 1.25, 1] : 1 }} transition={{ duration: 1.4, repeat: i === stage ? Infinity : 0 }}
                  className={clsx('h-2.5 w-2.5 rounded-full border', i <= stage ? 'border-cyan bg-cyan' : 'border-slate-300 bg-white')} />
                <span className={clsx('text-[9px] uppercase tracking-wider', i <= stage ? 'text-cyan-soft' : 'text-mute')}>{s}</span>
              </div>
              {i < STAGES.length - 1 && (
                <div className="relative mx-1 mb-4 h-px flex-1 bg-line">
                  <motion.div className="absolute inset-y-0 left-0 bg-cyan" initial={{ width: 0 }} animate={{ width: i < stage ? '100%' : '0%' }} transition={{ duration: 0.6 }} />
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="space-y-2">
          {FIELDS.map((f) => {
            const v = draft?.[f.key]
            const sub = f.sub ? draft?.[f.sub] : null
            const corr = draft?.corrections?.filter((c) => c.field === f.corrKey).at(-1)
            return (
              <div key={f.key} className="flex items-start gap-3 rounded-lg border border-slate-200/70 bg-slate-50/70 px-3 py-2">
                <span className={clsx('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full transition-all', v != null ? 'bg-emerald-500' : 'bg-slate-300')} />
                <div className="w-20 shrink-0 pt-0.5 text-[11px] text-mute">{f.label}</div>
                <div className="min-w-0 flex-1">
                  <AnimatePresence mode="popLayout">
                    <motion.div key={String(v)} initial={{ opacity: 0, x: 12, filter: 'blur(4px)' }} animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                      className={clsx('truncate text-sm font-medium', v == null && 'text-mute/60')}>
                      {v == null ? (f.key === 'job_number' ? '—' : 'listening…') : f.fmt ? f.fmt(v) : String(v)}
                    </motion.div>
                  </AnimatePresence>
                  {corr && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-0.5 flex items-center gap-1.5 text-[11px] text-warn">
                      <span className="line-through opacity-70">{f.fmt ? f.fmt(corr.from) : String(corr.from)}</span> → spoken correction captured
                    </motion.div>
                  )}
                  {sub != null && <div className="truncate text-[11px] text-mute">{String(sub)}</div>}
                </div>
              </div>
            )
          })}
        </div>
        <PartChecks draft={draft} />
      </div>
    </Panel>
  )
}

/** What the part's supplier needs from the mechanic; the report cannot be submitted until every check is answered. */
function PartChecks({ draft }: { draft: ClaimDraft | null }) {
  const req = draft?.evidence_required ?? []
  if (!req.length) return null
  const answers = draft?.part_evidence ?? {}
  const done = req.filter((r) => answers[r.key]).length
  return (
    <div className="mt-3 rounded-lg border border-slate-200/70 px-3 py-2.5">
      <div className="mb-1.5 flex items-center justify-between text-[11px]">
        <span className="font-semibold uppercase tracking-wider text-mute">Supplier part checks</span>
        <span className={clsx('num font-medium', done === req.length ? 'text-ok' : 'text-warn')}>{done}/{req.length}</span>
      </div>
      <div className="space-y-1">
        {req.map((r) => {
          const v = answers[r.key]
          return (
            <div key={r.key} className="flex items-baseline gap-2 text-[12px]">
              <span className={clsx('h-1.5 w-1.5 shrink-0 translate-y-[-1px] rounded-full', v ? 'bg-emerald-500' : 'bg-amber-400')} />
              <span className="w-28 shrink-0 text-mute">{r.label}</span>
              <AnimatePresence mode="popLayout">
                <motion.span key={v ?? 'q'} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className={clsx('min-w-0 truncate', v ? 'font-medium text-ink' : 'text-mute/70')}>
                  {v ?? r.question}
                </motion.span>
              </AnimatePresence>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function readyToSubmit(d: any): boolean {
  if (!d) return false
  return d.status === 'AWAITING_CONFIRMATION' || (!!d.info_answer && !d.info_answer.sent)
}

const SUBMIT_LABEL: Record<string, string> = {
  SALE: 'Save booking', JOB_CARD: 'Open claim ticket', SUBMIT: 'Submit to manufacturer', CUSTOMER_PAY: 'Close as customer pays',
  ASK_MECHANIC: 'Send question to mechanic', ANSWER: 'Send answer to manufacturer', APPROVE: 'Approve & reimburse dealer', REJECT: 'Reject claim',
  ASK_DEALER: 'Send question to dealership', RECOVER: 'Send warranty claim to supplier', NO_RECOVERY: 'Record no recovery', NEEDS_INFO: 'Hold for information',
}

/** Human in the loop: the analysis is read back, and only this button (or a spoken yes) saves it. */
function SubmitBar({ kind, draft, show, onSubmit }: { kind: AgentKind; draft: any; show: boolean; onSubmit: () => void }) {
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (!show) setBusy(false) }, [show])
  const label = kind === 'mechanic'
    ? (draft?.info_answer && !draft.info_answer.sent ? 'Send answer to showroom' : 'Submit report to showroom')
    : kind === 'showroom'
      ? SUBMIT_LABEL[draft?.action === 'TICKET_ACTION' ? draft?.ticket_action?.action : draft?.action] ?? 'Submit'
      : SUBMIT_LABEL[draft?.decision?.action] ?? 'Submit'
  const script: string | null = kind === 'mechanic' ? draft?.info_answer?.readback_script ?? null : draft?.readback_script ?? null
  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          className="rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-white p-3.5 shadow-sm">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-indigo-900"><ShieldAlert size={14} /> Review and submit</div>
          {script && <div className="mt-1.5 line-clamp-4 text-[12px] leading-snug text-slate-600">{script}</div>}
          <div className="mt-1.5 text-[11.5px] text-mute">Nothing is saved until you press Submit or say yes.</div>
          <button className="btn-primary mt-3 w-full justify-center bg-gradient-to-r from-indigo-600 to-violet-600" disabled={busy}
            onClick={() => { setBusy(true); onSubmit() }}>
            <Send size={15} /> {busy ? 'Submitting…' : label}
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

const TOOL_META: Record<string, { label: string; icon: typeof Zap }> = {
  capture_claim_details: { label: 'Capture & resolve details', icon: ScanLine },
  lookup_vehicle_build_record: { label: 'Vehicle build record', icon: Wrench },
  verify_customer_warranty: { label: 'Verify warranty', icon: BadgeCheck },
  detect_duplicate_claim: { label: 'Duplicate check', icon: ShieldAlert },
  evaluate_supplier_recovery: { label: 'Supplier recovery', icon: Zap },
  prepare_claim_readback: { label: 'Prepare read-back', icon: FileCheck2 },
  submit_warranty_claim: { label: 'File warranty claim', icon: FileCheck2 },
  discard_claim_draft: { label: 'Discard draft', icon: RotateCcw },
  void_filed_claim: { label: 'Undo filed claim', icon: RotateCcw },
  lookup_vehicle: { label: 'Vehicle history', icon: Search },
  list_stock: { label: 'Showroom stock', icon: Warehouse },
  capture_sale: { label: 'Prepare booking', icon: CarFront },
  capture_job_card: { label: 'Prepare claim ticket', icon: ClipboardList },
  review_ticket: { label: 'Mechanic report & analysis', icon: Bot },
  prepare_ticket_action: { label: 'Prepare decision', icon: Send },
  confirm_pending: { label: 'Save after confirmation', icon: FileCheck2 },
  discard_draft: { label: 'Discard draft', icon: RotateCcw },
  list_info_requests: { label: 'Questions from the showroom', icon: MessageSquare },
  prepare_info_answer: { label: 'Prepare answer', icon: HelpCircle },
  send_info_answer: { label: 'Send answer', icon: Send },
  claims_overview: { label: 'Claims overview', icon: BarChart3 },
  claim_detail: { label: 'Claim detail', icon: Search },
  batch_risk: { label: 'Batch risk', icon: Layers },
  supplier_summary: { label: 'Supplier summary', icon: Factory },
  dealership_summary: { label: 'Dealership summary', icon: Building2 },
  review_dealer_claim: { label: 'Verify dealer claim', icon: ShieldCheck },
  component_catalog: { label: 'Components & suppliers', icon: Layers },
  prepare_claim_decision: { label: 'Prepare claim decision', icon: Send },
  trace_supplier: { label: 'Trace part to supplier & batch', icon: Network },
  check_supplier_contract: { label: 'Supplier contract check', icon: FileSignature },
  prepare_recovery_decision: { label: 'Prepare recovery decision', icon: Send },
}

function summarize(t: ToolStep): string {
  const r = t.result
  if (!r) return 'running…'
  if (r.error) return r.error
  if (t.name === 'capture_claim_details') {
    if (r.readback?.blocked) return `Duplicate of ${r.readback.existing_claim?.claim_number}: blocked`
    if (r.readback?.ready) return 'All rules validated · read-back ready'
    const c = (r.changes ?? []).map((x: any) => `${x.field}${x.is_correction ? ' (corrected)' : ''}`).join(', ')
    return c ? `Captured ${c}` : (r.next_step ?? 'No change')
  }
  if (t.name === 'submit_warranty_claim') return r.filed ? `${r.claim_number} reported to the showroom` : r.error
  if (t.name === 'lookup_vehicle') return r.found ? `${r.vehicle.model} · ${r.vehicle.sold ? `sold ${r.vehicle.sale_date} to ${r.vehicle.customer_name}` : 'unsold stock'}` : 'Not found'
  if (['capture_sale', 'capture_job_card', 'prepare_ticket_action', 'prepare_info_answer'].includes(t.name)) return r.ready ? 'Validated · read-back ready' : r.error
  if (t.name === 'confirm_pending' && r.saved && r.kind === 'CLAIM_DECISION') return `${r.claim_number} · ${r.action.toLowerCase().replace('_', ' ')} · ${r.stage}`
  if (t.name === 'confirm_pending' && r.saved && r.kind === 'RECOVERY_DECISION') return `${r.claim_number} · ${r.action}${r.recovery_number ? ` · ${r.recovery_number}` : ''}`
  if (t.name === 'confirm_pending') return r.saved ? (r.kind === 'SALE' ? `Booked · ${r.customer_name}` : r.kind === 'TICKET_ACTION' ? `${r.claim_number} · ${r.stage}` : `Ticket ${r.job_number} opened`) : r.error
  if (t.name === 'list_stock') return `${r.models?.length ?? 0} model(s) · ${r.count} car(s) in stock`
  if (t.name === 'review_ticket') return r.ticket ? `${r.ticket.claim_number} · ${r.ticket.checks ? `${r.ticket.checks.length - r.ticket.failed_checks.length}/${r.ticket.checks.length} checks · ` : ''}${r.ticket.verdict}` : (r.next_step ?? 'Nothing waiting')
  if (t.name === 'component_catalog') return `${r.count} component(s)`
  if (t.name === 'list_info_requests') return `${r.count} question(s)`
  if (t.name === 'send_info_answer') return r.sent ? `Answer sent · ${r.claim_number}` : r.error
  if (t.name === 'claims_overview') return `${r.by_stage?.WITH_MANUFACTURER?.claims ?? 0} waiting for verification`
  if (t.name === 'batch_risk') return r.batches ? `${r.batches.length} batch(es) with failures` : `${r.batch_code ?? ''} traced`
  if (t.name === 'dealership_summary') return `${r.dealerships?.length ?? 0} dealership(s)`
  if (t.name === 'supplier_summary') return `${r.suppliers?.length ?? 0} supplier(s)`
  if (t.name === 'claim_detail') return r.found ? `${r.claim_number} · ${r.stage}` : r.error
  if (t.name === 'review_dealer_claim') return r.found ? `${r.claim_number} · ${r.checks.filter((c: any) => c.ok).length}/${r.checks.length} checks · ${r.recommendation ?? r.stage}` : (r.next_step ?? r.error)
  if (t.name === 'trace_supplier') return r.supplier ? `${r.supplier} · batch ${r.batch_code}` : (r.error ?? r.trace_status)
  if (t.name === 'check_supplier_contract') return r.recommendation ? `${r.status} · ${r.recommendation.decision}${r.amount_owed ? ` · ${inr(r.amount_owed)}` : ''}` : r.error
  if (['prepare_claim_decision', 'prepare_recovery_decision'].includes(t.name)) return r.ready ? 'Read-back ready' : r.error
  if (t.name === 'void_filed_claim') return r.voided ? `${r.claim_number} voided` : (r.readback_script ?? '')
  return r.next_step ?? 'done'
}

function ActionTimeline({ tools }: { tools: ToolStep[] }) {
  if (!tools.length) return <div className="flex flex-1 items-center justify-center px-6 text-center text-xs text-mute">Tool calls appear here as the agent works through the claim.</div>
  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto px-4 pb-4">
      <div className="absolute bottom-4 left-[27px] top-0 w-px bg-slate-200" />
      <AnimatePresence initial={false}>
        {tools.map((t) => {
          const meta = TOOL_META[t.name] ?? { label: t.name, icon: Zap }
          const Icon = meta.icon
          const err = t.result?.error
          return (
            <motion.div key={t.id} layout initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} className="relative mb-3 flex gap-3">
              <div className={clsx('relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
                !t.result ? 'border-violet-200 bg-violet-50 text-violet' : err ? 'border-red-200 bg-red-50 text-bad' : 'border-indigo-200 bg-indigo-50 text-cyan')}>
                {!t.result ? <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}><Icon size={12} /></motion.div> : <Icon size={12} />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-medium">{meta.label}</span>
                  {t.ms != null && <span className="num shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-cyan-soft">{t.ms} ms</span>}
                </div>
                <div className={clsx('mt-0.5 line-clamp-2 text-[11px]', err ? 'text-bad' : 'text-mute')}>{summarize(t)}</div>
              </div>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

function FiledOverlay({ filed }: { filed: FiledClaim | null }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!filed || filed.voided) return
    setShow(true)
    const t = setTimeout(() => setShow(false), 5200)
    return () => clearTimeout(t)
  }, [filed])
  return (
    <AnimatePresence>
      {show && filed && (
        <motion.div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm" />
          {Array.from({ length: 36 }).map((_, i) => (
            <motion.span key={i} className="absolute h-1.5 w-1.5 rounded-full" style={{ background: i % 3 ? '#4f46e5' : '#10b981' }}
              initial={{ x: 0, y: 0, opacity: 1 }} animate={{ x: Math.cos(i * 0.6) * (220 + (i % 5) * 50), y: Math.sin(i * 0.6) * (160 + (i % 4) * 40), opacity: 0 }}
              transition={{ duration: 1.6, ease: 'easeOut' }} />
          ))}
          <motion.div initial={{ scale: 0.92, y: 12, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            className={clsx('glass relative rounded-2xl border-2 px-12 py-8 text-center shadow-xl', filed.review ? 'border-amber-300' : 'border-emerald-300')}>
            <div className={clsx('label !text-sm', filed.review ? '!text-warn' : '!text-ok')}>
              {{ SALE: 'Booking recorded', JOB_CARD: 'Claim ticket opened', TICKET_ACTION: filed.claim_status === 'SUBMIT' ? 'Submitted to manufacturer'
                : filed.claim_status === 'CUSTOMER_PAY' ? 'Closed as paid repair' : 'Message sent', INFO_ANSWER: 'Answer sent', CLAIM: 'Failure report sent',
                CLAIM_DECISION: filed.claim_status === 'APPROVE' ? 'Dealer reimbursed' : filed.claim_status === 'REJECT' ? 'Claim rejected' : 'Question sent to dealership',
                RECOVERY_DECISION: filed.claim_status === 'RECOVER' ? 'Recovery sent to supplier' : filed.claim_status === 'NO_RECOVERY' ? 'No recovery recorded' : 'Recovery on hold' }[filed.kind]}
            </div>
            <div className="num mt-2 text-6xl font-bold gradient-text">{filed.claim_number}</div>
            {filed.claim_amount && <div className="mt-3 text-sm text-mute">Claim value {inr(filed.claim_amount)}</div>}
            {filed.detail && <div className="mt-3 max-w-md text-sm text-mute">{filed.detail}</div>}
            <div className="mt-4 flex items-center justify-center gap-2 rounded-lg bg-indigo-50 px-4 py-2.5 text-[12.5px] text-indigo-800">
              {filed.kind === 'SALE' ? <><ShieldCheck size={14} /> Added to the vehicle history · warranty started</>
                : filed.kind === 'JOB_CARD' ? <><Wrench size={14} /> On the mechanic’s workbench for inspection</>
                : filed.kind === 'TICKET_ACTION' ? <><Factory size={14} /> Claim ticket updated: see Claim tickets</>
                : filed.kind === 'INFO_ANSWER' ? <><MessageSquare size={14} /> The showroom has your answer</>
                : filed.kind === 'CLAIM_DECISION' ? <><Factory size={14} /> {filed.claim_status === 'APPROVE' ? 'Next: supplier recovery' : 'The dealership sees it on Claim tickets'}</>
                : filed.kind === 'RECOVERY_DECISION' ? <><Network size={14} /> Recorded on Supplier recovery</>
                : <><Bot size={14} /> Agent analysis done · the showroom decides next</>}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Row({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-slate-200/70 bg-slate-50/70 px-3 py-2">
      <span className={clsx('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', value ? 'bg-emerald-500' : 'bg-slate-300')} />
      <div className="w-20 shrink-0 pt-0.5 text-[11px] text-mute">{label}</div>
      <div className="min-w-0 flex-1">
        <AnimatePresence mode="popLayout">
          <motion.div key={String(value)} initial={{ opacity: 0, x: 12, filter: 'blur(4px)' }} animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
            className={clsx('truncate text-sm font-medium', !value && 'text-mute/60')}>{value || '—'}</motion.div>
        </AnimatePresence>
        {sub && <div className="truncate text-[11px] text-mute">{sub}</div>}
      </div>
    </div>
  )
}

const RECORD_LINK: Record<string, { to: string; label: (h: Record<string, any>) => string }> = {
  SALE: { to: '/vehicles', label: (h) => `Booked · ${h.customer_name} · ${h.model}` },
  JOB_CARD: { to: '/tickets', label: (h) => `Ticket ${h.job_number} · ${h.registration_number}` },
  CLAIM_DECISION: { to: '/claims', label: (h) => `${h.claim_number} · ${h.action === 'APPROVE' ? 'reimbursed' : h.action === 'REJECT' ? 'rejected' : 'asked the dealership'}` },
  RECOVERY_DECISION: { to: '/recovery', label: (h) => `${h.claim_number} · ${h.action === 'RECOVER' ? `${h.recovery_number ?? 'recovery'} sent to ${h.supplier}` : h.action === 'NO_RECOVERY' ? 'no recovery' : 'recovery on hold'}` },
  TICKET_ACTION: { to: '/tickets', label: (h) => `${h.claim_number} · ${h.action === 'SUBMIT' ? 'submitted' : h.action === 'CUSTOMER_PAY' ? 'customer pays' : h.action.toLowerCase().replace('_', ' ')}` },
}

/** Showroom right column: the vehicle or ticket the advisor is talking about, what is being prepared, and what was recorded. */
function ShowroomCard({ draft }: { draft: ShowroomDraft | null }) {
  const v = draft?.vehicle
  const t = draft?.ticket
  const pending = draft?.status === 'AWAITING_CONFIRMATION'
  const action = draft?.action
  const rec = action === 'SALE' ? draft?.sale : draft?.job_card
  return (
    <>
      {t ? (
        <Panel title={`Ticket ${t.claim_number}`} icon={<Bot size={14} />} tone="ok" sub={`${t.customer_name ?? ''} · ${t.registration_number}`} hot
          right={<Pill tone="cyan">{t.stage.replace(/_/g, ' ').toLowerCase()}</Pill>}>
          <div className="space-y-2 px-4 pb-4">
            <Row label="Problem" value={t.complaint} sub={t.job_number ?? undefined} />
            <Row label="Mechanic" value={t.failure} sub={`${t.mechanic ?? ''} · ${t.part ?? ''} · ${inr(t.amount)}`} />
            {!!t.checks?.length && (
              <div className="rounded-lg border border-slate-200/70 px-3 py-1.5">
                <div className="flex items-center justify-between pb-0.5 pt-1 text-[11px]">
                  <span className="font-semibold uppercase tracking-wider text-mute">Manufacturer warranty contract</span>
                  <span className="num text-mute">{t.warranty_contract?.plan ?? ''}</span>
                </div>
                {t.checks.map((x) => <Check key={x.check} ok={x.ok} label={x.check} detail={x.detail} />)}
              </div>
            )}
            <VerdictCard verdict={t.verdict} reasons={t.verdict_reasons} />
          </div>
        </Panel>
      ) : (
        <Panel title="Vehicle history" icon={<History size={14} />} tone="ok" sub="Looked up as the advisor speaks" hot={!!v}
          right={v ? <Pill tone={v.sold ? 'ok' : 'warn'}>{v.sold ? 'Sold' : 'In stock'}</Pill> : <Pill tone="mute">Waiting</Pill>}>
          <div className="space-y-2 px-4 pb-4">
            <Row label="Vehicle" value={v ? (v.registration_number ?? 'Registration to follow') : null} sub={v && `${v.model} ${v.variant ?? ''}${v.colour ? ` · ${v.colour}` : ''} · VIN …${v.vin.slice(-6)}`} />
            <Row label="Customer" value={v?.customer_name} sub={v?.sale_date && `Bought ${v.sale_date}`} />
            <Row label="Warranty" value={v?.warranty_plan} sub={v?.warranty_until && `Valid till ${v.warranty_until}`} />
            <Row label="History" value={v ? `${v.previous_claims.length} claim(s) · ${v.open_job_cards.length} open ticket(s)` : null}
              sub={v?.previous_claims[0] && `Last: ${v.previous_claims[0].claim_number} on ${v.previous_claims[0].repair_date}`} />
          </div>
        </Panel>
      )}
      {!t && !!draft?.models?.length && (
        <Panel title="Models available" icon={<Warehouse size={14} />} tone="sky" sub="Unsold stock at this showroom">
          <div className="space-y-1.5 px-4 pb-4">
            {draft.models.map((m) => <Row key={m.model} label={`${m.in_stock} in stock`} value={m.model} sub={`${m.variants.join(', ')} · ${m.colours.join(', ')}`} />)}
          </div>
        </Panel>
      )}
      <Panel title={action === 'SALE' ? 'Booking' : action === 'TICKET_ACTION' ? 'Decision' : 'Claim ticket'}
        icon={action === 'SALE' ? <CarFront size={14} /> : action === 'TICKET_ACTION' ? <Send size={14} /> : <ClipboardList size={14} />} tone="cyan"
        sub="Saved only on your Submit or yes" hot={pending}
        right={pending ? <Pill tone="violet" pulse>Read-back</Pill> : draft?.status === 'SUBMITTED' ? <Pill tone="ok">Saved</Pill> : <Pill tone="mute">Draft</Pill>}>
        <div className="space-y-2 px-4 pb-4">
          {action === 'SALE' ? (
            <>
              <Row label="Customer" value={rec?.customer_name} sub={rec?.customer_phone} />
              <Row label="Car" value={rec && `${rec.model} ${rec.variant ?? ''}`} sub={rec && `${rec.colour ?? ''} · VIN …${String(rec.vin).slice(-6)}`} />
              <Row label="Registration" value={rec ? (rec.registration_number ?? 'To follow') : null} sub={rec?.sale_date && `Sale date ${rec.sale_date}`} />
            </>
          ) : action === 'TICKET_ACTION' ? (
            <>
              <Row label="Ticket" value={draft?.ticket_action?.claim_number} />
              <Row label="Action" value={draft?.ticket_action?.action.replace('_', ' ').toLowerCase()} sub={draft?.ticket_action?.note ?? undefined} />
            </>
          ) : (
            <>
              <Row label="Problem" value={rec?.complaint} />
              <Row label="Odometer" value={rec?.odometer_km != null ? `${Number(rec.odometer_km).toLocaleString('en-IN')} km` : null} />
              <Row label="Goes to" value={rec ? 'Workshop mechanic' : null} sub={rec && 'Inspection and failure report'} />
            </>
          )}
          <Recorded items={draft?.history ?? []} />
        </div>
      </Panel>
    </>
  )
}

/** What this session wrote to the database, each linking to the screen that lists it. */
function Recorded({ items }: { items: Record<string, any>[] }) {
  if (!items.length) return null
  return (
    <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-mute">Recorded in this session</div>
      <AnimatePresence initial={false}>
        {items.map((h, i) => {
          const link = RECORD_LINK[h.kind]
          if (!link) return null
          return (
            <motion.div key={i} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}>
              <Link to={link.to} className="group flex items-center gap-2 rounded-lg bg-emerald-50/70 px-2.5 py-1.5 text-[12px] text-emerald-900 ring-1 ring-emerald-200 transition hover:bg-emerald-100">
                <BadgeCheck size={13} className="shrink-0" /> <span className="truncate">{link.label(h)}</span>
                <ArrowUpRight size={13} className="ml-auto shrink-0 opacity-50 transition group-hover:opacity-100" />
              </Link>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

/** Mechanic: questions from the showroom, and the answer being read back. */
function InfoCard({ draft }: { draft: ClaimDraft | null }) {
  const reqs = draft?.info_requests ?? []
  const ans = draft?.info_answer
  if (!reqs.length && !ans) return null
  return (
    <Panel title="Questions from the showroom" icon={<MessageSquare size={14} />} tone="warn" hot={!!ans && !ans.sent}
      right={ans?.sent ? <Pill tone="ok">Sent</Pill> : ans ? <Pill tone="violet" pulse>Read-back</Pill> : <Pill tone="warn">{reqs.length} waiting</Pill>}>
      <div className="space-y-2 px-4 pb-4">
        {reqs.map((r) => <Row key={r.claim_number} label={r.claim_number} value={r.question} sub={r.failure} />)}
        {ans && <Row label="Answer" value={ans.answer} sub={ans.sent ? 'Back with the showroom' : 'Waiting for the mechanic’s yes'} />}
        {ans?.sent && <Link to="/history" className="flex items-center gap-1.5 text-[12px] font-medium text-cyan hover:underline">See it in my reports <ArrowUpRight size={12} /></Link>}
      </div>
    </Panel>
  )
}

const REC_TONE: Record<string, 'ok' | 'bad' | 'warn'> = { APPROVE: 'ok', RECOVER: 'ok', REJECT: 'bad', NO_RECOVERY: 'bad', ASK_DEALER: 'warn', NEEDS_INFO: 'warn' }
const say = (x: string) => x.toLowerCase().replace(/_/g, ' ')

function Check({ ok, label, detail }: { ok: boolean; label: string; detail: ReactNode }) {
  return (
    <motion.div layout initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="flex gap-2.5 py-1">
      {ok ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-500" /> : <XCircle size={15} className="mt-0.5 shrink-0 text-red-500" />}
      <div className="min-w-0">
        <div className="text-[12.5px] font-medium text-ink">{label}</div>
        <div className="text-[11.5px] leading-snug text-mute">{detail}</div>
      </div>
    </motion.div>
  )
}

/** Manufacturer right column: the claim being verified, the supplier recovery being worked, the decision being read back. */
function ManufacturerCard({ draft }: { draft: ManufacturerDraft | null }) {
  const c = draft?.claim
  const r = draft?.recovery
  const d = draft?.decision
  const pending = draft?.status === 'AWAITING_CONFIRMATION'
  const v = draft?.view
  const step = !r ? 0 : r.done ? 3 : r.recommendation ? 2 : 1
  return (
    <>
      {!c && !r && !v && (
        <Panel title="Warranty process" icon={<Factory size={14} />} tone="violet" sub="Verify · reimburse · recover from the supplier">
          <div className="px-4 pb-4 text-[12.5px] leading-relaxed text-mute">
            Say “any dealer claims to verify?”. The agent lays out the checks, you decide, and after the dealer is reimbursed it
            traces the part to its supplier and batch, checks the contract and records your recovery decision.
          </div>
        </Panel>
      )}
      {c && (
        <Panel title={`Dealer claim ${c.claim_number}`} icon={<ShieldCheck size={14} />} tone="ok" sub={`${c.dealership ?? ''} · ${c.vehicle} · ${c.model}`} hot={!r}
          right={c.recommendation ? <Pill tone={REC_TONE[c.recommendation]}>Recommend {say(c.recommendation)}</Pill> : <Pill tone="cyan">{say(c.stage)}</Pill>}>
          <div className="space-y-1 px-4 pb-4">
            <Row label="Failure" value={c.failure} sub={`${c.part ?? ''} · ${c.mechanic ?? ''} · ${c.odometer_km?.toLocaleString('en-IN') ?? '—'} km · ${c.repair_date}`} />
            <Row label="Claim" value={inr(c.amount)} sub={`Parts ${inr(c.parts_cost)} · labour ${inr(c.labour_cost)}`} />
            {!r && !!c.part_evidence?.length && (
              <Row label="Part checks" value={c.part_evidence.filter((e) => e.value).map((e) => `${e.label}: ${e.value}`).join(' · ') || null} sub="Reported by the mechanic for the supplier" />
            )}
            {r ? (
              <div className="flex items-center gap-1.5 border-t border-slate-100 pt-2 text-[12px] text-mute">
                <CheckCircle2 size={13} className="text-emerald-500" /> {c.checks.filter((x) => x.ok).length} of {c.checks.length} checks passed
              </div>
            ) : (
              <AnimatePresence initial={false}>
                <motion.div className="border-t border-slate-100 pt-1.5" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                  {c.checks.map((x) => <Check key={x.check} ok={x.ok} label={x.check} detail={x.detail} />)}
                </motion.div>
              </AnimatePresence>
            )}
            {!r && !!c.waiting.length && <div className="pt-1 text-[11px] text-mute">Also waiting: {c.waiting.join(', ')}</div>}
          </div>
        </Panel>
      )}
      {r && (
        <Panel title={`Supplier recovery ${r.claim_number}`} icon={<Network size={14} />} tone="violet" sub="Trace → contract → decision" hot
          right={r.done ? <Pill tone={REC_TONE[r.done]}>{say(r.done)}</Pill> : r.recommendation ? <Pill tone={REC_TONE[r.recommendation.decision]}>Recommend {say(r.recommendation.decision)}</Pill> : <Pill tone="violet">Tracing</Pill>}>
          <div className="space-y-2 px-4 pb-4">
            <div className="flex gap-1.5">
              {['Trace', 'Contract', 'Decision'].map((t, i) => (
                <div key={t} className="flex-1">
                  <motion.div className={clsx('h-1 rounded-full', i < step ? 'bg-violet-500' : 'bg-slate-200')} layout />
                  <div className={clsx('mt-1 text-[10.5px] font-medium', i < step ? 'text-violet' : 'text-mute')}>{t}</div>
                </div>
              ))}
            </div>
            <Row label="Supplier" value={r.supplier ?? say(r.trace_status ?? 'not traced')} sub={r.component && `${r.component} · ${r.part_number}`} />
            <Row label="Batch" value={r.batch_code} sub={r.batch ? `${r.batch.vehicles_failed} of ${r.batch.vehicles_fitted} cars failed · ${Math.round(r.batch.failure_rate * 100)}%${r.batch.relative_risk ? ` · ${r.batch.relative_risk}× other batches` : ''}` : (r.fitted_on && `Fitted ${r.fitted_on}`)} />
            {r.already_recovered && <Row label="Earlier" value="Same repair already recovered" sub={r.earlier_recoveries.map((e) => e.recovery_id).join(', ')} />}
            {r.contract && (
              <>
                <Row label="Contract" value={r.contract.contract_number ?? say(r.contract.status)} sub={r.contract.coverage_months ? `${r.contract.coverage_months} months / ${Number(r.contract.coverage_km).toLocaleString('en-IN')} km · ends ${r.contract.window_end} · failed at ${r.contract.months_in_service} months` : r.contract.reasons?.join('; ')} />
                {r.contract.amount_owed != null && <Row label="Owed" value={inr(r.contract.amount_owed)} sub={`Parts ${inr(r.contract.part_amount)} (${r.contract.part_recovery_pct}%) · labour ${inr(r.contract.labour_amount)} (${r.contract.labour_recovery_pct}%)`} />}
              </>
            )}
            {r.recommendation && <div className="rounded-lg bg-violet-50/70 px-3 py-2 text-[12px] leading-snug text-violet-900 ring-1 ring-violet-200">{r.recommendation.explanation}</div>}
          </div>
        </Panel>
      )}
      {(d || !!draft?.history?.length) && (
        <Panel title="Decision" icon={<Send size={14} />} tone="cyan" sub="Saved only on your Submit or yes" hot={pending}
          right={pending ? <Pill tone="violet" pulse>Read-back</Pill> : draft?.status === 'SUBMITTED' ? <Pill tone="ok">Saved</Pill> : <Pill tone="mute">Draft</Pill>}>
          <div className="space-y-2 px-4 pb-4">
            {d && <Row label={d.kind === 'CLAIM' ? 'Claim' : 'Recovery'} value={`${d.claim_number} · ${say(d.action)}`} sub={d.note ?? (d.amount != null ? inr(d.amount) : undefined)} />}
            <Recorded items={draft?.history ?? []} />
          </div>
        </Panel>
      )}
      {v && <AnswerCard v={v} />}
    </>
  )
}

/** Manufacturer: the latest answer to a question, shown as data. */
function AnswerCard({ v }: { v: NonNullable<ManufacturerDraft['view']> }) {
  return (
    <Panel title={v.title} icon={<BarChart3 size={14} />} tone="sky" sub="From the warranty records" right={<Pill tone="cyan">{v.tool.replace(/_/g, ' ')}</Pill>}>
      <div className="space-y-2 px-4 pb-4">
        {v.tool === 'claims_overview' && Object.entries(v.data.by_stage as Record<string, { claims: number; amount: number }>).map(([k, x]) => (
          <Row key={k} label={k.replace(/_/g, ' ').toLowerCase()} value={`${x.claims} claim(s)`} sub={inr(x.amount)} />
        ))}
        {v.tool === 'batch_risk' && (v.data.batches ?? []).map((b: any) => (
          <Row key={`${b.part_number}-${b.batch_code}`} label={b.batch_code} value={`${b.vehicles_failed}/${b.vehicles_fitted} failed · ${Math.round(b.failure_rate * 100)}%`} sub={`${b.part_name} · ${b.supplier_name}`} />
        ))}
        {v.tool === 'batch_risk' && v.data.batch_code && <Row label={v.data.batch_code} value={`${v.data.vehicles_failed}/${v.data.vehicles_fitted} failed`} sub={`${v.data.part?.name} · ${v.data.supplier?.name}`} />}
        {v.tool === 'dealership_summary' && (v.data.dealerships ?? []).map((d: any) => (
          <Row key={d.code} label={d.city} value={d.name} sub={`${d.sold} sold · ${d.claims} claims · ${d.waiting_for_manufacturer} to verify · ${inr(d.reimbursed)} reimbursed`} />
        ))}
        {v.tool === 'supplier_summary' && (v.data.suppliers ?? []).map((x: any) => (
          <Row key={x.code} label={x.code} value={x.supplier} sub={`${x.claims} claims · ${inr(x.claim_cost)} · recovered ${inr(x.recovered)}`} />
        ))}
        {v.tool === 'component_catalog' && (v.data.components ?? []).map((x: any) => (
          <Row key={x.part_number} label={x.part_number} value={`${x.component} · ${x.in_house ? 'in-house' : x.suppliers.map((s: any) => s.name).join(', ') || '—'}`}
            sub={[x.contract && `${x.contract.coverage} · parts ${x.contract.parts_pct}% / labour ${x.contract.labour_pct}%`,
              x.batches.length && `${x.batches.length} batch(es), ${x.batches.reduce((a: number, b: any) => a + b.failed, 0)} failed`].filter(Boolean).join(' · ')} />
        ))}
        {v.tool === 'claim_detail' && Object.entries(v.data).filter(([, x]) => x != null && typeof x !== 'object').slice(0, 9).map(([k, x]) => (
          <Row key={k} label={k.replace(/_/g, ' ')} value={String(x)} />
        ))}
      </div>
    </Panel>
  )
}
