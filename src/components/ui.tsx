import clsx from 'clsx'
import { animate, motion, useMotionValue, useTransform, type Variants } from 'framer-motion'
import { type MutableRefObject, type ReactNode, useEffect, useRef } from 'react'

export const EASE = [0.22, 1, 0.36, 1] as const

const ICON_TONE = {
  cyan: 'bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-sm shadow-indigo-200',
  violet: 'bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-sm shadow-violet-200',
  ok: 'bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-sm shadow-emerald-200',
  warn: 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm shadow-amber-200',
  bad: 'bg-gradient-to-br from-rose-500 to-red-500 text-white shadow-sm shadow-rose-200',
  sky: 'bg-gradient-to-br from-sky-500 to-cyan-500 text-white shadow-sm shadow-sky-200',
} as const
export type IconTone = keyof typeof ICON_TONE

export function Panel({ title, icon, right, children, className, hot, delay = 0, sub, tone = 'cyan' }: {
  title?: string; icon?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; hot?: boolean; delay?: number; sub?: string; tone?: IconTone
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay, ease: EASE }}
      className={clsx('glass rounded-xl', hot && 'glass-hot', className)}
    >
      {title && (
        <header className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-3">
          <div className="flex min-w-0 items-center gap-2">
            {icon && <span className={clsx('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', ICON_TONE[tone])}>{icon}</span>}
            <div className="min-w-0">
              <h3 className="truncate text-[13px] font-semibold text-ink">{title}</h3>
              {sub && <div className="truncate text-[11px] text-mute">{sub}</div>}
            </div>
          </div>
          {right}
        </header>
      )}
      {children}
    </motion.section>
  )
}

/** Counts up from the previous value whenever `value` changes. */
export function Count({ value, decimals = 0, prefix = '', suffix = '', className, duration = 1.2 }: {
  value: number | null | undefined; decimals?: number; prefix?: string; suffix?: string; className?: string; duration?: number
}) {
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => prefix + v.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix)
  useEffect(() => {
    if (value == null) return
    const c = animate(mv, value, { duration, ease: [0.16, 1, 0.3, 1] })
    return () => c.stop()
  }, [value, mv, duration])
  if (value == null) return <span className={className}>–</span>
  return <motion.span className={clsx('num', className)}>{text}</motion.span>
}

export type Tone = 'cyan' | 'violet' | 'ok' | 'warn' | 'bad' | 'mute'
const TONES: Record<Tone, string> = {
  cyan: 'text-indigo-700 bg-indigo-50 ring-indigo-200',
  violet: 'text-violet-700 bg-violet-50 ring-violet-200',
  ok: 'text-emerald-700 bg-emerald-50 ring-emerald-200',
  warn: 'text-amber-700 bg-amber-50 ring-amber-200',
  bad: 'text-red-700 bg-red-50 ring-red-200',
  mute: 'text-slate-600 bg-slate-100 ring-slate-200',
}

export function Pill({ tone = 'cyan', children, pulse, className }: { tone?: Tone; children: ReactNode; pulse?: boolean; className?: string }) {
  return (
    <span className={clsx('inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset', TONES[tone], className)}>
      {pulse && <span className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-50" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" /></span>}
      {children}
    </span>
  )
}

export function Radial({ value, size = 120, stroke = 10, label, sub, color = '#4f46e5' }: { value: number; size?: number; stroke?: number; label?: ReactNode; sub?: string; color?: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#eef1f6" strokeWidth={stroke} fill="none" />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.max(0, Math.min(1, value))) }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-2xl font-semibold">{label}</div>
        {sub && <div className="mt-0.5 text-[10px] text-mute">{sub}</div>}
      </div>
    </div>
  )
}

export function Spark({ data, height = 44, color = '#4f46e5' }: { data: number[]; height?: number; color?: string }) {
  if (data.length < 2) return <div style={{ height }} className="flex items-center text-xs text-mute">Not enough data yet</div>
  const max = Math.max(...data), min = Math.min(...data)
  const pts = data.map((v, i) => [(i / (data.length - 1)) * 100, height - 4 - ((v - min) / (max - min || 1)) * (height - 8)])
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ')
  return (
    <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
      <defs>
        <linearGradient id="sparkfill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".18" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient>
      </defs>
      <motion.path d={`${d} L100,${height} L0,${height} Z`} fill="url(#sparkfill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} />
      <motion.path d={d} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2 }} />
    </svg>
  )
}

/** Live mirrored waveform driven by a level ref (drawn on the dark voice stage). */
export function Waveform({ levels, bars = 48, height = 56 }: { levels: MutableRefObject<{ mic: number; agent: number }>; bars?: number; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cvs = ref.current!
    const ctx = cvs.getContext('2d')!
    const hist: { m: number; a: number }[] = Array.from({ length: bars }, () => ({ m: 0, a: 0 }))
    let raf = 0
    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const w = cvs.clientWidth, h = cvs.clientHeight
      if (cvs.width !== w * dpr) { cvs.width = w * dpr; cvs.height = h * dpr }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      hist.shift(); hist.push({ m: levels.current.mic, a: levels.current.agent })
      const bw = w / bars
      hist.forEach((v, i) => {
        const amp = Math.max(v.m, v.a)
        const bh = Math.max(2, amp * h * 0.95 * (0.6 + 0.4 * Math.sin(i * 0.7 + performance.now() / 180)))
        ctx.fillStyle = v.a > v.m ? '#c4b5fd' : '#93c5fd'
        ctx.globalAlpha = 0.25 + 0.75 * (i / bars)
        const x = i * bw + bw * 0.2
        ctx.beginPath()
        ctx.roundRect(x, h / 2 - bh / 2, bw * 0.6, bh, 2)
        ctx.fill()
      })
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [levels, bars])
  return <canvas ref={ref} className="w-full" style={{ height }} />
}

export function Stagger({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div className={className} initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}>
      {children}
    </motion.div>
  )
}
export const item: Variants = { hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE } } }

/** A KPI tile: label, animated number, footnote. */
export function Kpi({ icon, label, value, foot, prefix, suffix, decimals, tone = 'cyan', onClick }: {
  icon: ReactNode; label: string; value: number | null | undefined; foot?: string; prefix?: string; suffix?: string; decimals?: number; tone?: 'cyan' | 'ok' | 'violet' | 'warn' | 'bad'
  onClick?: () => void
}) {
  const t = {
    cyan: { wash: 'from-indigo-100/80', bar: 'from-indigo-500 to-sky-400', chip: 'cyan' },
    ok: { wash: 'from-emerald-100/80', bar: 'from-emerald-500 to-teal-400', chip: 'ok' },
    violet: { wash: 'from-violet-100/80', bar: 'from-violet-500 to-fuchsia-400', chip: 'violet' },
    warn: { wash: 'from-amber-100/80', bar: 'from-amber-400 to-orange-400', chip: 'warn' },
    bad: { wash: 'from-rose-100/80', bar: 'from-rose-500 to-red-400', chip: 'bad' },
  }[tone]
  return (
    <motion.div variants={item} whileHover={{ y: -2 }} transition={{ duration: 0.2 }} onClick={onClick} role={onClick ? 'button' : undefined}
      className={clsx('glass relative overflow-hidden rounded-xl p-4', onClick && 'cursor-pointer transition-shadow hover:shadow-md hover:ring-1 hover:ring-indigo-200')}>
      <div className={clsx('pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-gradient-to-br to-transparent', t.wash)} />
      <div className={clsx('absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r', t.bar)} />
      <div className="relative flex items-start justify-between gap-2">
        <span className="pt-0.5 text-[12px] font-medium leading-tight text-slate-500">{label}</span>
        <span className={clsx('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', ICON_TONE[t.chip as IconTone])}>{icon}</span>
      </div>
      <div className="relative mt-1.5 text-[26px] font-semibold leading-tight tracking-tight text-ink"><Count value={value} prefix={prefix} suffix={suffix} decimals={decimals} /></div>
      {foot && <div className="relative mt-0.5 truncate text-[11.5px] text-slate-500">{foot}</div>}
    </motion.div>
  )
}

export function Empty({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center text-[12.5px] text-mute">{icon}{children}</div>
}
