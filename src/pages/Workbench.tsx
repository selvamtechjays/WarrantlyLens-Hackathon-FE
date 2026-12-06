import clsx from 'clsx'
import { motion } from 'framer-motion'
import { CheckCircle2, ClipboardList, Gauge } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { EASE } from '../components/ui'
import { type JobCard, STAGE_LABEL, api } from '../lib/api'
import { useData } from '../lib/hooks'
import AgentConsole from './AgentConsole'

/** Mechanic: open claim tickets from the showroom on top, the workshop voice agent below. */
export default function Workbench() {
  const { data: jobs, refresh } = useData(() => api.jobCards(), [], 10000)
  const [sel, setSel] = useState<string | null>(null)
  const ordered = useMemo(() => {
    const all = jobs ?? []
    return [...all.filter((j) => j.status === 'OPEN'), ...all.filter((j) => j.status !== 'OPEN').slice(0, 4)]
  }, [jobs])
  const job = ordered.find((j) => j.job_number === sel) ?? null

  useEffect(() => {
    if (!sel) { const first = ordered.find((j) => j.status === 'OPEN'); if (first) setSel(first.job_number) }
  }, [ordered, sel])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 text-[12px] font-medium text-slate-500">
        <ClipboardList size={14} /> Claim tickets from the showroom
        <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">{(jobs ?? []).filter((j) => j.status === 'OPEN').length} open</span>
      </div>
      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
        {!ordered.length && <div className="glass rounded-xl px-4 py-4 text-[12.5px] text-mute">No claim tickets yet. The showroom opens them at the service desk.</div>}
        {ordered.map((j, i) => <JobTile key={j.job_number} job={j} on={sel === j.job_number} i={i} onClick={() => setSel(j.job_number)} />)}
      </div>
      <AgentConsole kind="mechanic" job={job} onDone={refresh} className="xl:h-[calc(100vh-232px)] xl:min-h-[640px]" />
    </div>
  )
}

function JobTile({ job, on, i, onClick }: { job: JobCard; on: boolean; i: number; onClick: () => void }) {
  const open = job.status === 'OPEN'
  return (
    <motion.button onClick={onClick} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, ease: EASE }}
      whileHover={{ y: -2 }}
      className={clsx('glass relative w-[260px] shrink-0 overflow-hidden rounded-xl px-3.5 py-3 text-left transition-shadow',
        on && 'ring-2 ring-indigo-400 ring-offset-1', !open && 'opacity-75')}>
      <div className={clsx('absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r', open ? 'from-amber-400 to-orange-400' : 'from-emerald-400 to-teal-400')} />
      <div className="flex items-center justify-between">
        <span className="num text-[13px] font-semibold text-ink">{job.job_number}</span>
        {open ? <span className="text-[11px] font-medium text-amber-700">Open</span>
          : <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-700"><CheckCircle2 size={11} /> {job.claim ? job.claim.claim_number : 'Reported'}</span>}
      </div>
      <div className="mt-0.5 truncate text-[12.5px] font-medium text-slate-700">{job.registration_number} · {job.model}</div>
      <div className="mt-0.5 truncate text-[11.5px] text-mute">{job.complaint}</div>
      <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
        <span className="flex items-center gap-1"><Gauge size={11} /> {job.odometer_km != null ? `${job.odometer_km.toLocaleString('en-IN')} km` : '—'}</span>
        {job.claim && <span>{STAGE_LABEL[job.claim.stage]}</span>}
      </div>
    </motion.button>
  )
}
