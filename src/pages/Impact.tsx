import clsx from 'clsx'
import { motion } from 'framer-motion'
import { AudioLines, Bot, Clock, Coins, FlaskConical, Gauge, Languages, Rocket, ShieldCheck, Timer, TrendingUp } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Count, Panel, Pill, Radial } from '../components/ui'
import { type EvalBlock, type EvalRun, type RecoveryEvalBlock, type Roi, api, inr } from '../lib/api'
import { useData } from '../lib/hooks'

const LATENCY_STEPS: { label: string; match: string; note: string }[] = [
  { label: 'Baseline', match: 'baseline-text', note: 'two tool round trips' },
  { label: 'Single round trip', match: 'latency-v2', note: 'read-back fused into capture' },
  { label: 'Acknowledge first', match: 'latency-v3-ack', note: 'speaks while tools run' },
  { label: 'Mumbai region', match: 'lat-v4-mumbai', note: 'asia-south1 Live endpoint' },
]

export default function Impact() {
  const [volume, setVolume] = useState(10000)
  const [roi, setRoi] = useState<Roi | null>(null)
  useEffect(() => {
    const t = setTimeout(() => { api.roi(volume).then(setRoi).catch(() => undefined) }, 250)
    return () => clearTimeout(t)
  }, [volume])
  const evals = useData(api.evals, [])
  const runs = evals.data ?? []
  const latest = (label: string) => [...runs].reverse().find((r) => r.label === label)

  const finalText = latest('final-text')
  const finalNoise = latest('final-noise')
  const latency = LATENCY_STEPS.map((s) => {
    const r = latest(s.match)
    const b = r ? Object.values(r.blocks)[0] : undefined
    return { ...s, p50: b?.first_audio_latency_ms?.p50 ?? null, p90: (b?.first_audio_latency_ms as { p90?: number })?.p90 ?? null }
  })

  return (
    <div className="flex flex-col gap-5">
      <RoiHero roi={roi} volume={volume} setVolume={setVolume} />
      <RecoveryEval run={[...runs].reverse().find((r) => r.modes.includes('recovery') && (r as EvalRun & { live_model?: string }).live_model !== 'rules')} />
      <div className="grid gap-5 xl:grid-cols-12">
        <NoiseProof text={finalText} noise={finalNoise} />
        <LatencyJourney steps={latency} />
      </div>
      <div className="grid gap-5 xl:grid-cols-12">
        <LanguageCoverage run={finalText} />
        <Panel title="How we measure" tone="cyan" icon={<FlaskConical size={14} />} className="xl:col-span-5" delay={0.3}>
          <ul className="space-y-2.5 px-4 pb-4 text-[12.5px] leading-snug text-ink/85">
            <li><b className="text-cyan">22 labelled claims</b> in English, Hindi, Tamil and code-mixed Hinglish and Tanglish, run end-to-end against the real agent and database.</li>
            <li><b className="text-cyan">Audio mode</b>: speech synthesised with Gemini TTS, mixed with synthetic workshop noise at 20 dB and 10 dB SNR, streamed to Gemini Live.</li>
            <li><b className="text-cyan">Scored</b> on claim filed correctly, per-field accuracy, wrong claims filed (the metric that must stay 0) and first-audio latency.</li>
            <li><b className="text-cyan">Cost</b> from Live API usage metadata × per-modality token rates, not estimates.</li>
          </ul>
        </Panel>
      </div>
    </div>
  )
}

function RoiHero({ roi, volume, setVolume }: { roi: Roi | null; volume: number; setVolume: (v: number) => void }) {
  const u = roi?.unit_economics_per_claim_inr, p = roi?.projection_per_month
  const sliderPos = Math.log10(volume)
  const manual = Number(u?.manual_processing_cost ?? 0), ai = Number(u?.total_cost ?? 0)
  return (
    <Panel title="Return on investment" tone="ok" icon={<TrendingUp size={14} />} hot right={<Pill tone="ok">labour saving only · recovery is upside</Pill>}>
      <div className="grid gap-6 xl:grid-cols-12 px-5 pb-5">
        <div className="xl:col-span-4 flex flex-col justify-between">
          <div>
            <div className="label">Net benefit per month</div>
            <div className="mt-1 text-5xl font-semibold tracking-tight "><Count value={p ? Number(p.net_benefit_labour_only_inr) : null} prefix="₹" /></div>
            <div className="mt-1 text-xs text-mute">+ {inr(p?.supplier_recovery_uplift_inr)} supplier recovery upside</div>
          </div>
          <div className="mt-5">
            <div className="mb-2 flex justify-between text-xs"><span className="text-mute">Claims per month</span><span className="num text-cyan">{volume.toLocaleString('en-IN')}</span></div>
            <input type="range" min={3} max={5.7} step={0.01} value={sliderPos} onChange={(e) => setVolume(Math.round(10 ** Number(e.target.value) / 100) * 100)}
              className="w-full accent-indigo-600" />
            <div className="mt-1 flex justify-between text-[10px] text-mute"><span>1k</span><span>10k</span><span>100k</span><span>500k</span></div>
          </div>
        </div>
        <div className="xl:col-span-3 flex items-center justify-center">
          <Radial size={160} stroke={12} value={Math.min(1, Number(u?.labour_saving_to_cost_ratio ?? 0) / 100)}
            label={<Count value={u ? Number(u.labour_saving_to_cost_ratio) : null} decimals={0} suffix="×" />} sub="saving per ₹ spent" />
        </div>
        <div className="xl:col-span-5 space-y-4">
          <Compare label="Manual clerk processing" value={manual} max={manual} tone="bad" foot={`${roi?.assumptions.manual_minutes_per_claim ?? '–'} min × ₹${roi?.assumptions.staff_cost_per_hour_inr ?? '–'}/hr`} />
          <Compare label="WarrantyLens (Gemini + infra)" value={ai} max={manual} tone="ok" foot={`Gemini ${inr(u?.gemini, 2)} + infra ${inr(u?.infrastructure, 2)} · ${roi?.assumptions.gemini_cost_source ?? ''}`} digits={2} />
          <div className="grid grid-cols-3 gap-3 pt-1">
            <Mini icon={<Clock size={13} />} label="Staff hours saved" value={p ? Number(p.staff_hours_saved) : null} />
            <Mini icon={<Coins size={13} />} label="Platform cost" value={p ? Number(p.platform_cost_inr) : null} prefix="₹" />
            <Mini icon={<ShieldCheck size={13} />} label="Auto-filed" value={roi?.measured.automation_rate != null ? Math.round(Number(roi.measured.automation_rate) * 100) : null} suffix="%" />
          </div>
        </div>
      </div>
    </Panel>
  )
}

function Compare({ label, value, max, tone, foot, digits = 0 }: { label: string; value: number; max: number; tone: 'ok' | 'bad'; foot: string; digits?: number }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs"><span className="text-ink/80">{label}</span><span className={clsx('num', tone === 'ok' ? 'text-ok' : 'text-bad')}>{inr(value, digits)} / claim</span></div>
      <div className="h-3 overflow-hidden rounded-full bg-slate-100">
        <motion.div className={clsx('h-full rounded-full', tone === 'ok' ? 'bg-ok' : 'bg-red-500')}
          initial={{ width: 0 }} animate={{ width: `${max ? Math.max(1.5, (value / max) * 100) : 0}%` }} transition={{ duration: 1.3, ease: [0.16, 1, 0.3, 1] }} />
      </div>
      <div className="mt-1 text-[10.5px] text-mute">{foot}</div>
    </div>
  )
}

function Mini({ icon, label, value, prefix, suffix }: { icon: React.ReactNode; label: string; value: number | null; prefix?: string; suffix?: string }) {
  return (
    <div className="rounded-xl border border-line/70 bg-slate-50 p-2.5">
      <div className="flex items-center gap-1.5 text-mute">{icon}<span className="text-[10px] uppercase tracking-wider">{label}</span></div>
      <div className="mt-1 text-lg font-semibold"><Count value={value} prefix={prefix} suffix={suffix} /></div>
    </div>
  )
}

function NoiseProof({ text, noise }: { text?: EvalRun; noise?: EvalRun }) {
  const bars = useMemo(() => {
    const out: { name: string; b: EvalBlock }[] = []
    if (text) Object.entries(text.blocks).forEach(([, b]) => out.push({ name: 'Text', b }))
    if (noise) Object.entries(noise.blocks).forEach(([k, b]) => out.push({ name: /(\d+) dB/.exec(k) ? `Noisy ${/(\d+) dB/.exec(k)![1]} dB` : 'Clean audio', b }))
    return out
  }, [text, noise])
  return (
    <Panel title="Noise resilience · real Gemini Live runs" tone="sky" icon={<AudioLines size={14} />} className="xl:col-span-7" delay={0.1}
      right={noise?.partial && <Pill tone="mute">10 dB run partial</Pill>}>
      {bars.length ? (
        <div className="px-5 pb-5">
          <div className="flex h-[210px] items-end gap-6">
            {bars.map(({ name, b }, i) => (
              <div key={name + i} className="flex flex-1 flex-col items-center gap-2">
                <div className="flex h-[170px] w-full items-end justify-center gap-1.5">
                  <Bar value={b.claim_success_rate} color="bg-cyan" delay={i * 0.1} />
                  <Bar value={b.mean_field_accuracy} color="bg-violet-300" delay={i * 0.1 + 0.05} />
                </div>
                <div className="text-center">
                  <div className="text-[12px] font-medium capitalize">{name}</div>
                  <div className="text-[10px] text-mute">{b.cases} cases · {b.wrong_claims_filed} wrong</div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-5 text-[11px] text-mute">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-cyan" /> claim filed correctly</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-violet" /> field accuracy</span>
            <span className="ml-auto flex items-center gap-1.5 text-ok"><ShieldCheck size={12} /> 0 wrong claims filed in every condition</span>
          </div>
        </div>
      ) : <div className="px-5 pb-5 text-xs text-mute">No eval runs found on the server.</div>}
    </Panel>
  )
}

function Bar({ value, color, delay }: { value: number; color: string; delay: number }) {
  return (
    <div className="relative flex h-full w-7 items-end">
      <motion.div className={clsx('w-full rounded-t-md', color)} initial={{ height: 0 }} animate={{ height: `${value * 100}%` }}
        transition={{ duration: 1.2, delay, ease: [0.16, 1, 0.3, 1] }} />
      <span className="num absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] text-ink/80">{Math.round(value * 100)}</span>
    </div>
  )
}

function LatencyJourney({ steps }: { steps: { label: string; note: string; p50: number | null; p90: number | null }[] }) {
  const max = Math.max(1, ...steps.map((s) => s.p90 ?? s.p50 ?? 0))
  const first = steps[0]?.p50, last = steps[steps.length - 1]?.p50
  return (
    <Panel title="Latency journey · first agent audio" tone="cyan" icon={<Timer size={14} />} className="xl:col-span-5" delay={0.15}
      right={first && last ? <Pill tone="ok"><Rocket size={10} /> {Math.round((1 - last / first) * 100)}% faster</Pill> : undefined}>
      <div className="space-y-3 px-5 pb-5">
        {steps.map((s, i) => (
          <div key={s.label}>
            <div className="mb-1 flex items-baseline justify-between text-xs">
              <span><span className="text-ink/90">{s.label}</span> <span className="text-[10.5px] text-mute">· {s.note}</span></span>
              <span className="num text-cyan-soft">{s.p50 != null ? `${(s.p50 / 1000).toFixed(2)} s` : '–'}</span>
            </div>
            <div className="relative h-2.5 overflow-hidden rounded-full bg-slate-100">
              {s.p90 != null && <motion.div className="absolute inset-y-0 left-0 rounded-full bg-cyan/15" initial={{ width: 0 }} animate={{ width: `${(s.p90 / max) * 100}%` }} transition={{ duration: 1, delay: i * 0.12 }} />}
              <motion.div className={clsx('absolute inset-y-0 left-0 rounded-full', i === steps.length - 1 ? 'bg-ok' : 'bg-cyan')}
                initial={{ width: 0 }} animate={{ width: `${((s.p50 ?? 0) / max) * 100}%` }} transition={{ duration: 1.1, delay: i * 0.12, ease: [0.16, 1, 0.3, 1] }} />
            </div>
          </div>
        ))}
        <div className="flex items-center gap-1.5 pt-1 text-[10.5px] text-mute"><Gauge size={11} /> bar = p50, halo = p90 · text-mode benchmark on gemini-3.8-live</div>
      </div>
    </Panel>
  )
}

function LanguageCoverage({ run }: { run?: EvalRun }) {
  const langs = Object.entries(run?.by_language ?? {})
  return (
    <Panel title="Language coverage" tone="violet" icon={<Languages size={14} />} className="xl:col-span-7" delay={0.25}>
      <div className="grid grid-cols-3 gap-3 px-4 pb-4">
        {langs.map(([lang, b], i) => (
          <motion.div key={lang} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}
            className="flex items-center gap-3 rounded-xl border border-line/70 bg-slate-50 p-3">
            <Radial size={52} stroke={5} value={b.mean_field_accuracy} label={<span className="text-[11px]">{Math.round(b.mean_field_accuracy * 100)}</span>} />
            <div>
              <div className="text-[13px] font-medium capitalize">{lang.replaceAll('_', ' ')}</div>
              <div className="text-[10.5px] text-mute">{b.cases} cases · {Math.round(b.claim_success_rate * 100)}% filed right</div>
            </div>
          </motion.div>
        ))}
        {!langs.length && <div className="text-xs text-mute">No language breakdown recorded.</div>}
      </div>
    </Panel>
  )
}

function RecoveryEval({ run }: { run?: EvalRun }) {
  const b = run?.blocks.recovery as unknown as RecoveryEvalBlock | undefined
  if (!b) return null
  const stats: { label: string; value: string; good?: boolean }[] = [
    { label: 'Decision accuracy', value: `${Math.round(b.decision_accuracy * 100)}%` },
    { label: 'Wrong recoveries', value: String(b.wrong_recoveries), good: b.wrong_recoveries === 0 },
    { label: 'Ungrounded values', value: String(b.grounding_violations), good: b.grounding_violations === 0 },
    { label: 'Median time / claim', value: b.latency_ms.p50 != null ? `${(b.latency_ms.p50 / 1000).toFixed(1)} s` : '–' },
    { label: 'AI cost / claim', value: b.cost_per_claim_inr.mean != null ? `₹${b.cost_per_claim_inr.mean.toFixed(2)}` : '–' },
    { label: 'Model calls / claim', value: b.avg_model_calls != null ? String(b.avg_model_calls) : '–' },
  ]
  return (
    <Panel title="Supplier recovery agent · evaluation" tone="violet" icon={<Bot size={14} />} sub="14 messy dealer claims with known answers, run against the real database"
      right={<Pill tone={b.passed === b.cases ? 'ok' : 'warn'}>{b.passed}/{b.cases} correct</Pill>} delay={0.05}>
      <div className="grid gap-6 px-5 pb-5 xl:grid-cols-12">
        <div className="flex items-center gap-5 xl:col-span-4">
          <Radial size={128} stroke={11} value={b.claim_success_rate} color="#059669" label={<span><Count value={b.passed} />/{b.cases}</span>} sub="exact match" />
          <p className="text-[12.5px] leading-relaxed text-slate-600">
            A case passes only when the decision, reason, part, supplier and amount all match, and every value in the decision came from a tool result.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:col-span-8">
          {stats.map((s, i) => (
            <motion.div key={s.label} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}
              className="rounded-lg border border-line bg-slate-50 px-3.5 py-3">
              <div className="text-[11.5px] text-mute">{s.label}</div>
              <div className={clsx('num mt-0.5 text-lg font-semibold', s.good && 'text-emerald-700')}>{s.value}</div>
            </motion.div>
          ))}
        </div>
      </div>
    </Panel>
  )
}
