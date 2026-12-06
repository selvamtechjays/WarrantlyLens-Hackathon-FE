import { motion } from 'framer-motion'
import { ArrowRight, ScanSearch } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import type { RecoveryDecision } from '../lib/api'
import { inr } from '../lib/api'
import { useLiveEvents } from '../lib/hooks'
import { DECISION_META, DecisionPill, type LiveStep, StageTrack, stageViews } from './recovery'
import { Panel } from './ui'

/** After the voice agent files a claim, the recovery agent picks it up. This follows it live on the voice screen. */
export function RecoveryHandoff({ claim }: { claim: string }) {
  const { events } = useLiveEvents(120)
  const { live, decision } = useMemo(() => {
    const mine = events.filter((e) => e.payload?.claim_ref === claim)
    const decided = mine.find((e) => e.event_type === 'RECOVERY_DECIDED')
    const steps: LiveStep[] = mine
      .filter((e) => e.event_type === 'RECOVERY_STAGE')
      .reverse()
      .map((e) => ({ stage: String(e.payload?.stage ?? ''), summary: String(e.payload?.summary ?? '') }))
    return { live: steps, decision: (decided?.payload?.decision as RecoveryDecision | undefined) ?? null }
  }, [events, claim])

  const running = !decision
  const views = stageViews(decision, live, running)
  const latest = running ? live.at(-1)?.summary ?? 'Picking up the claim…' : decision?.explanation
  return (
    <Panel title="Supplier recovery" icon={<ScanSearch size={14} />} sub={`${claim} handed to the recovery agent`} right={<DecisionPill d={decision} running={running} />}>
      <div className="px-4 pb-4">
        <StageTrack views={views} compact reveal={0.08} />
        <motion.div key={latest} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[12px] leading-snug text-slate-600">
          {decision?.decision && (
            <div className="mb-0.5 font-semibold text-ink">
              {DECISION_META[decision.decision].label}{decision.amount != null ? ` · ${inr(decision.amount)}` : ''}
            </div>
          )}
          {latest}
        </motion.div>
        {decision && (
          <Link to="/recovery" className="mt-3 flex items-center gap-1.5 text-[12.5px] font-medium text-cyan hover:text-cyan-soft">
            Review on the Recovery Desk <ArrowRight size={13} />
          </Link>
        )}
      </div>
    </Panel>
  )
}
