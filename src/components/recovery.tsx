import clsx from 'clsx'
import { motion } from 'framer-motion'
import { Car, Check, ClipboardList, FileSignature, Loader2, Minus, Factory, UserCheck } from 'lucide-react'
import type { DecisionKind, RecoveryDecision } from '../lib/api'
import { EASE, Pill, type Tone } from './ui'

/** The five stages a claim moves through. The agent chooses the tool order; these are the labels people see. */
export const PIPELINE = [
  { key: 'Claim intake', label: 'Claim intake', icon: ClipboardList },
  { key: 'Vehicle history', label: 'Vehicle history', icon: Car },
  { key: 'Find supplier', label: 'Find supplier', icon: Factory },
  { key: 'Contract check', label: 'Contract check', icon: FileSignature },
  { key: 'Human review', label: 'Human review', icon: UserCheck },
] as const

export type StageState = 'done' | 'active' | 'skipped' | 'pending'
export interface StageView { key: string; label: string; state: StageState; summary: string | null }
export interface LiveStep { stage: string; summary: string }

export const DECISION_META: Record<DecisionKind, { label: string; tone: Tone; short: string }> = {
  RECOVER: { label: 'Recover from supplier', tone: 'ok', short: 'Recover' },
  NO_RECOVERY: { label: 'Not eligible to recover', tone: 'bad', short: 'Not eligible' },
  NEEDS_INFO: { label: 'Needs more information', tone: 'warn', short: 'Needs info' },
}

export function DecisionPill({ d, running }: { d: RecoveryDecision | null | undefined; running?: boolean }) {
  if (running) return <Pill tone="cyan" pulse>Agent working</Pill>
  if (!d) return <Pill tone="mute">Not checked</Pill>
  if (d.status === 'FAILED' || !d.decision) return <Pill tone="bad">Agent error</Pill>
  const m = DECISION_META[d.decision]
  return <Pill tone={m.tone}>{m.short}</Pill>
}

export function ReviewPill({ d }: { d: RecoveryDecision | null | undefined }) {
  if (!d?.decision) return null
  const map = { PENDING: ['warn', 'Awaiting review'], CONFIRMED: ['ok', 'Confirmed'], OVERRIDDEN: ['violet', 'Overridden'], VOIDED: ['mute', 'Voided'] } as const
  const [tone, label] = map[d.review_status ?? 'PENDING']
  return <Pill tone={tone}>{label}</Pill>
}

/** Work out each stage's state from the decision's steps (or live steps while the agent runs). */
export function stageViews(d: RecoveryDecision | null | undefined, live: LiveStep[] | null, running: boolean): StageView[] {
  const steps: LiveStep[] = running ? live ?? [] : (d?.steps ?? []).filter((s) => s.summary)
  const decided = !running && !!d?.decision
  let activeSet = false
  return PIPELINE.map(({ key, label }) => {
    if (key === 'Human review') {
      if (!decided) return { key, label, state: 'pending' as StageState, summary: null }
      const rs = d!.review_status
      if (rs === 'CONFIRMED' || rs === 'OVERRIDDEN') return { key, label, state: 'done' as StageState, summary: `${rs === 'CONFIRMED' ? 'Confirmed' : 'Overridden'} by ${d!.reviewed_by ?? 'manager'}` }
      if (rs === 'VOIDED') return { key, label, state: 'skipped' as StageState, summary: 'Claim voided' }
      return { key, label, state: 'active' as StageState, summary: 'Waiting for a manager' }
    }
    const hits = steps.filter((s) => s.stage === key)
    if (hits.length) return { key, label, state: 'done' as StageState, summary: hits.map((h) => h.summary).join(' · ') }
    if (decided) return { key, label, state: 'skipped' as StageState, summary: 'Not needed for this decision' }
    if (running && !activeSet) { activeSet = true; return { key, label, state: 'active' as StageState, summary: 'Working…' } }
    return { key, label, state: 'pending' as StageState, summary: null }
  })
}

/** Horizontal stepper. `reveal` staggers the stages in, so a finished run reads as a sequence. */
export function StageTrack({ views, compact, reveal = 0.12, onDark }: { views: StageView[]; compact?: boolean; reveal?: number; onDark?: boolean }) {
  return (
    <ol className={clsx('grid', compact ? 'gap-1' : 'gap-2')} style={{ gridTemplateColumns: `repeat(${views.length}, minmax(0, 1fr))` }}>
      {views.map((v, i) => {
        const Icon = PIPELINE[i].icon
        const next = views[i + 1]
        return (
          <motion.li key={v.key} className="relative min-w-0" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * reveal, duration: 0.35, ease: EASE }}>
            {next && (
              <div className={clsx('absolute top-[17px] h-0.5 rounded-full', compact ? 'left-[calc(50%+18px)] right-[calc(-50%+18px)]' : 'left-[calc(50%+22px)] right-[calc(-50%+22px)]', onDark ? 'bg-white/10' : 'bg-slate-200')}>
                <motion.div className="h-full rounded-full bg-cyan" initial={{ width: 0 }}
                  animate={{ width: v.state === 'done' && (next.state === 'done' || next.state === 'active') ? '100%' : '0%' }}
                  transition={{ delay: i * reveal + 0.15, duration: 0.5, ease: EASE }} />
              </div>
            )}
            <div className="flex flex-col items-center text-center">
              <motion.div
                className={clsx('relative z-10 flex items-center justify-center rounded-full border-2 transition-colors duration-300',
                  compact ? 'h-9 w-9' : 'h-9 w-9',
                  v.state === 'done' && 'border-cyan bg-cyan text-white',
                  v.state === 'active' && (onDark ? 'border-indigo-300 bg-navy text-indigo-200' : 'border-cyan bg-white text-cyan'),
                  v.state === 'skipped' && (onDark ? 'border-dashed border-white/20 bg-transparent text-white/30' : 'border-dashed border-slate-300 bg-white text-slate-300'),
                  v.state === 'pending' && (onDark ? 'border-white/15 bg-transparent text-white/30' : 'border-slate-200 bg-white text-slate-400'))}
              >
                {v.state === 'active' && <span className="absolute inset-0 animate-ping rounded-full border-2 border-indigo-300 opacity-40" />}
                {v.state === 'done' ? <Check size={16} strokeWidth={2.5} /> : v.state === 'skipped' ? <Minus size={15} /> : v.state === 'active' && v.key !== 'Human review' ? <Loader2 size={15} className="animate-spin" /> : <Icon size={15} />}
              </motion.div>
              <div className={clsx('mt-2 text-[12px] font-semibold', onDark ? 'text-white/90' : v.state === 'pending' || v.state === 'skipped' ? 'text-slate-400' : 'text-ink')}>{v.label}</div>
              {!compact && (
                <div className={clsx('mt-0.5 line-clamp-3 px-1 text-[11px] leading-snug', v.state === 'skipped' ? 'text-slate-400' : 'text-mute')}>{v.summary ?? ' '}</div>
              )}
            </div>
          </motion.li>
        )
      })}
    </ol>
  )
}
