import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Boxes, Car, CircleDollarSign, Factory, Network, ShieldAlert, TrendingUp } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Kpi, Panel, Pill, Stagger, item } from '../components/ui'
import { type BatchRow, type BatchTrace, api, inr } from '../lib/api'
import { useData } from '../lib/hooks'

export default function Traceability() {
  const batches = useData(api.batches, [])
  const [params] = useSearchParams()
  const [selected, setSelected] = useState<{ code: string; part: string } | null>(
    params.get('batch') ? { code: params.get('batch')!, part: params.get('part') ?? '' } : null)
  const rows = useMemo(() => [...(batches.data ?? [])].sort((a, b) => b.failure_rate - a.failure_rate), [batches.data])
  useEffect(() => {
    if (selected || !rows.length) return
    const r = rows.find((x) => x.batch_code === 'B-17') ?? rows[0]
    setSelected({ code: r.batch_code, part: r.part_number })
  }, [rows, selected])
  const trace = useData(() => (selected ? api.batch(selected.code, selected.part) : Promise.resolve(null)), [selected?.code, selected?.part])
  const t = trace.data

  return (
    <div className="grid items-start gap-5 xl:grid-cols-12">
      <Panel title="Batches by failure rate" tone="sky" icon={<Boxes size={14} />} className="flex flex-col xl:sticky xl:top-0 xl:col-span-3">
        <Stagger className="max-h-[calc(100vh-200px)] space-y-1.5 overflow-y-auto px-3 pb-3">
          {rows.map((b) => <BatchButton key={b.part_number + b.batch_code} b={b} active={b.batch_code === selected?.code && b.part_number === selected?.part} onClick={() => setSelected({ code: b.batch_code, part: b.part_number })} />)}
        </Stagger>
      </Panel>

      <div className="flex min-w-0 flex-col gap-5 xl:col-span-9">
        <AnimatePresence mode="wait">
          {t && (
            <motion.div key={t.batch_code} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="flex flex-col gap-5">
              <div className="grid grid-cols-2 gap-4 2xl:grid-cols-4">
                <Stat icon={<Car size={15} />} label="Vehicles fitted" value={t.vehicles_fitted} />
                <Stat icon={<AlertTriangle size={15} />} label="Failed in field" value={t.vehicles_failed} tone="bad" />
                {t.relative_risk == null && t.vehicles_failed > 0
                  ? <Stat icon={<TrendingUp size={15} />} label="Other batches · this one is the outlier" value={0} suffix="% fail" tone="bad" />
                  : <Stat icon={<TrendingUp size={15} />} label="Relative risk vs other batches" value={t.relative_risk} decimals={1} suffix="×" tone={t.relative_risk && t.relative_risk > 1.5 ? 'bad' : 'cyan'} />}
                <Stat icon={<CircleDollarSign size={15} />} label="Recoverable from supplier" value={Object.values(t.recovery_totals).reduce((a, v) => a + Number(v), 0)} prefix="₹" tone="ok" />
              </div>
              <Panel tone="bad" title={`Trace graph · ${t.part.name} · batch ${t.batch_code}`} icon={<Network size={14} />} hot
                right={<Pill tone={t.failure_rate > 0.2 ? 'bad' : 'cyan'} pulse={t.failure_rate > 0.2}>{Math.round(t.failure_rate * 100)}% failure rate</Pill>}>
                <TraceGraph t={t} />
              </Panel>
              <div className="grid gap-5 lg:grid-cols-2">
                <Panel title="Failed vehicles → claims" tone="bad" icon={<ShieldAlert size={14} />}>
                  <div className="space-y-2 px-4 pb-4">
                    {t.failures.length ? t.failures.map((f, i) => (
                      <motion.div key={f.claim_number} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 * i }}
                        className="rounded-xl border border-bad/25 bg-bad/[.06] p-3 text-[12.5px]">
                        <div className="flex items-center justify-between"><span className="num text-cyan-soft">{f.registration_number}</span><span className="num text-mute">{f.claim_number}</span></div>
                        <div className="mt-1 text-ink/85">{f.failure_description}</div>
                        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-mute">
                          <span>{f.odometer_km.toLocaleString('en-IN')} km</span><span>{f.months_at_failure} months</span><span>serial <span className="num">{f.serial_number}</span></span>
                          {f.recoverable_amount && <span className="text-ok">recover {inr(f.recoverable_amount)} · {f.recovery_status?.replaceAll('_', ' ').toLowerCase()}</span>}
                        </div>
                      </motion.div>
                    )) : <div className="text-xs text-mute">No failures recorded for this batch.</div>}
                  </div>
                </Panel>
                <Panel title="At-risk vehicles · same batch, not failed yet" tone="warn" icon={<Car size={14} />}>
                  <div className="grid grid-cols-2 gap-2 px-4 pb-4">
                    {t.at_risk_vehicles.map((v, i) => (
                      <motion.div key={v.serial_number} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.05 * i }}
                        className="rounded-xl border border-warn/20 bg-warn/[.05] p-2.5 text-[12px]">
                        <div className="num text-ink">{v.registration_number}</div>
                        <div className="text-[11px] text-mute">{v.model}{v.last_recorded_odometer_km ? ` · ${v.last_recorded_odometer_km.toLocaleString('en-IN')} km` : ''}</div>
                      </motion.div>
                    ))}
                    {!t.at_risk_vehicles.length && <div className="text-xs text-mute">None.</div>}
                  </div>
                </Panel>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {!t && <div className="flex flex-1 items-center justify-center text-mute">{batches.error ?? 'Loading the trace graph…'}</div>}
      </div>
    </div>
  )
}

function BatchButton({ b, active, onClick }: { b: BatchRow; active: boolean; onClick: () => void }) {
  const hot = b.failure_rate >= 0.2
  return (
    <motion.button variants={item} onClick={onClick} whileHover={{ x: 3 }}
      className={clsx('relative w-full rounded-xl border px-3 py-2.5 text-left transition-colors', active ? 'border-cyan/50 bg-cyan/10' : 'border-line/70 bg-slate-50 hover:border-cyan/30')}>
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium">{b.part_name}</span>
        <span className={clsx('num text-[12px]', hot ? 'text-bad' : 'text-mute')}>{Math.round(b.failure_rate * 100)}%</span>
      </div>
      <div className="mt-0.5 text-[11px] text-mute">Batch <span className="num text-ink/80">{b.batch_code}</span> · {b.supplier_name}</div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-100">
        <motion.div className={clsx('h-full rounded-full', hot ? 'bg-red-500' : 'bg-cyan')}
          initial={{ width: 0 }} animate={{ width: `${Math.max(3, b.failure_rate * 100)}%` }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }} />
      </div>
      <div className="mt-1 text-[10px] text-mute">{b.vehicles_failed}/{b.vehicles_fitted} vehicles failed{b.average_km_at_failure ? ` · avg ${b.average_km_at_failure.toLocaleString('en-IN')} km` : ''}</div>
    </motion.button>
  )
}

function Stat({ icon, label, value, prefix, suffix, decimals, tone = 'cyan' }: { icon: React.ReactNode; label: string; value: number | null; prefix?: string; suffix?: string; decimals?: number; tone?: 'cyan' | 'bad' | 'ok' }) {
  return <Kpi icon={icon} label={label} value={value} prefix={prefix} suffix={suffix} decimals={decimals} tone={tone} />
}

/** Supplier → batch → every vehicle fitted, failures glowing red with a pulse travelling along the link. */
function TraceGraph({ t }: { t: BatchTrace }) {
  const W = 1000, H = 330
  const vehicles = [
    ...t.failures.map((f) => ({ id: f.serial_number, reg: f.registration_number, failed: true, sub: `${f.odometer_km.toLocaleString('en-IN')} km` })),
    ...t.at_risk_vehicles.map((v) => ({ id: v.serial_number, reg: v.registration_number, failed: false, sub: v.model })),
  ]
  const n = Math.max(1, vehicles.length)
  const supplier = { x: 110, y: H / 2 }, batch = { x: 420, y: H / 2 }
  const pos = vehicles.map((_, i) => ({ x: 800, y: n === 1 ? H / 2 : 30 + (i * (H - 60)) / (n - 1) }))
  return (
    <div className="px-2 pb-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[330px] w-full">
        <defs>
          <linearGradient id="lnk" x1="0" x2="1"><stop offset="0" stopColor="#4f46e5" stopOpacity=".2" /><stop offset="1" stopColor="#4f46e5" stopOpacity=".7" /></linearGradient>
          <linearGradient id="lnkbad" x1="0" x2="1"><stop offset="0" stopColor="#dc2626" stopOpacity=".2" /><stop offset="1" stopColor="#dc2626" stopOpacity=".95" /></linearGradient>
          <filter id="glow"><feGaussianBlur stdDeviation="4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        </defs>

        <motion.path d={`M${supplier.x + 70},${supplier.y} C${supplier.x + 170},${supplier.y} ${batch.x - 170},${batch.y} ${batch.x - 60},${batch.y}`}
          stroke="url(#lnk)" strokeWidth="3" fill="none" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8 }} />

        {pos.map((p, i) => {
          const v = vehicles[i]
          const d = `M${batch.x + 60},${batch.y} C${batch.x + 200},${batch.y} ${p.x - 200},${p.y} ${p.x - 75},${p.y}`
          return (
            <g key={v.id}>
              <motion.path id={`edge-${i}`} d={d} stroke={v.failed ? 'url(#lnkbad)' : 'url(#lnk)'} strokeWidth={v.failed ? 2.5 : 1.4} fill="none"
                strokeDasharray={v.failed ? undefined : '4 5'} initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.9, delay: 0.5 + i * 0.06 }} />
              {v.failed && (
                <circle r="4" fill="#ef4444">
                  <animateMotion dur="1.8s" repeatCount="indefinite" path={d} begin={`${i * 0.3}s`} />
                </circle>
              )}
              <motion.g initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.8 + i * 0.06 }}>
                <rect x={p.x - 75} y={p.y - 14} width="170" height="28" rx="9" fill={v.failed ? '#fef2f2' : '#f8fafc'}
                  stroke={v.failed ? '#dc2626' : '#e2e8f0'} />
                <text x={p.x - 62} y={p.y + 4} fill={v.failed ? '#b91c1c' : '#334155'} fontSize="12" fontFamily="JetBrains Mono Variable">{v.reg}</text>
                <text x={p.x + 86} y={p.y + 4} fill="#64748b" fontSize="10" textAnchor="end">{v.failed ? 'FAILED' : 'at risk'}</text>
              </motion.g>
            </g>
          )
        })}

        <Node x={supplier.x} y={supplier.y} icon="factory" title={t.supplier.name} sub={t.supplier.code} />
        <Node x={batch.x} y={batch.y} icon="batch" title={`Batch ${t.batch_code}`} sub={`${t.part.name} · ${t.part.part_number}`} hot={t.failure_rate > 0.2} />
      </svg>
      <div className="flex gap-5 px-3 text-[11px] text-mute">
        <span className="flex items-center gap-1.5"><Factory size={12} /> supplier</span>
        <span className="flex items-center gap-1.5"><Boxes size={12} /> production batch</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-bad" /> failed vehicle (claim filed)</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 border-t border-dashed border-cyan" /> fitted, not failed yet</span>
        {t.other_batches_failure_rate != null && <span className="ml-auto">Other batches of this part fail at <span className="num text-ink">{Math.round(t.other_batches_failure_rate * 100)}%</span></span>}
      </div>
    </div>
  )
}

function Node({ x, y, title, sub, hot, icon }: { x: number; y: number; title: string; sub: string; hot?: boolean; icon: 'factory' | 'batch' }) {
  const col = hot ? '#dc2626' : '#4f46e5'
  return (
    <motion.g initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 18 }} style={{ transformOrigin: `${x}px ${y}px` }}>
      <circle cx={x} cy={y} r="56" fill="none" stroke={col} strokeOpacity=".25">
        <animate attributeName="r" values="52;64;52" dur="3s" repeatCount="indefinite" />
        <animate attributeName="stroke-opacity" values=".35;0;.35" dur="3s" repeatCount="indefinite" />
      </circle>
      <circle cx={x} cy={y} r="46" fill="#ffffff" stroke={col} strokeWidth="1.5" />
      <text x={x} y={y - 4} textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="600">{icon === 'batch' ? title : title.split(' ')[0]}</text>
      <text x={x} y={y + 13} textAnchor="middle" fill="#64748b" fontSize="9.5">{icon === 'batch' ? sub.split(' · ')[0] : sub}</text>
      {icon === 'factory' && <text x={x} y={y + 76} textAnchor="middle" fill="#475569" fontSize="11">{title}</text>}
      {icon === 'batch' && <text x={x} y={y + 76} textAnchor="middle" fill="#475569" fontSize="11">{sub}</text>}
    </motion.g>
  )
}
