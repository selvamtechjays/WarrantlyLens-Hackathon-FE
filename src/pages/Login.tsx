import clsx from 'clsx'
import { AnimatePresence, motion, useAnimationFrame } from 'framer-motion'
import { ArrowRight, Boxes, Factory, KeyRound, Loader2, ScanSearch, Store, UserRound, Wrench } from 'lucide-react'
import { useRef, useState } from 'react'
import { EASE } from '../components/ui'
import { type User, api, auth } from '../lib/api'

// Prototype logins (one per role). Shown on purpose so reviewers can try every dashboard.
const DEMO = [
  { username: 'showroom', password: 'showroom@123', role: 'Showroom', who: 'Arun Prakash · Service Manager', icon: Store, tone: 'from-sky-500 to-indigo-500' },
  { username: 'mechanic', password: 'mechanic@123', role: 'Mechanic', who: 'Murugan Selvaraj · Technician', icon: Wrench, tone: 'from-amber-400 to-orange-500' },
  { username: 'manufacturer', password: 'oem@123', role: 'Manufacturer', who: 'Kavitha Raman · Warranty Lead', icon: Factory, tone: 'from-violet-500 to-fuchsia-500' },
  { username: 'supplier', password: 'supplier@123', role: 'Supplier', who: 'Senthil Kumar · Meenakshi Auto Electricals', icon: Boxes, tone: 'from-emerald-500 to-teal-500' },
]

const SUPPLIERS = [['supplier', 'Meenakshi'], ['kaveri', 'Kaveri'], ['shakti', 'Shakti'], ['deccan', 'Deccan'], ['nilgiri', 'Nilgiri']] as const

export default function Login({ onLogin }: { onLogin: (u: { token: string; user: User }) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = async (u = username, p = password) => {
    setBusy(true); setErr(null)
    try {
      const res = await api.login(u, p)
      auth.set(res)
      onLogin(res)
    } catch (e) {
      setErr((e as Error).message.replace(/^\d+: /, ''))
    } finally { setBusy(false) }
  }

  return (
    <div className="flex h-full bg-[#070d20]">
      {/* ------------------------------------------------ machine stage */}
      <div className="relative hidden flex-[1.25] overflow-hidden lg:block">
        <Blueprint />
        <Machine />
        <div className="absolute left-12 top-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 to-violet-500 text-white shadow-lg shadow-indigo-900/50"><ScanSearch size={20} /></div>
          <div>
            <div className="text-[18px] font-semibold tracking-tight text-white">WarrantyLens</div>
            <div className="text-[12px] text-slate-400">Agentic warranty desk</div>
          </div>
        </div>
        <div className="absolute bottom-12 left-12 right-12">
          <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.7, ease: EASE }}
            className="max-w-xl text-[34px] font-semibold leading-[1.15] tracking-tight text-white">
            From the service desk to the supplier,<br /><span className="bg-gradient-to-r from-sky-300 via-indigo-300 to-fuchsia-300 bg-clip-text text-transparent">one warranty chain, run by voice.</span>
          </motion.h1>
          <Chain />
        </div>
      </div>

      {/* ------------------------------------------------ sign in */}
      <div className="relative flex flex-1 items-center justify-center overflow-y-auto px-6 py-10"
        style={{ background: 'radial-gradient(900px 500px at 80% -10%, rgba(99,102,241,.14), transparent), #f4f6fb' }}>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }} className="w-full max-w-[420px]">
          <h2 className="text-[24px] font-semibold tracking-tight text-ink">Sign in</h2>
          <p className="mt-1 text-[13px] text-mute">Each role gets its own dashboard and its own agent.</p>

          <form className="mt-6 space-y-3" onSubmit={(e) => { e.preventDefault(); submit() }}>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-slate-600">Username</span>
              <div className="relative"><UserRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input className="field !pl-9" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" placeholder="showroom, mechanic, manufacturer or supplier" /></div>
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-slate-600">Password</span>
              <div className="relative"><KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input className="field !pl-9" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></div>
            </label>
            <AnimatePresence>
              {err && <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-bad ring-1 ring-red-200">{err}</motion.div>}
            </AnimatePresence>
            <button className="btn-primary w-full bg-gradient-to-r from-indigo-600 to-violet-600 !py-2.5" disabled={busy || !username || !password}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <>Sign in <ArrowRight size={15} /></>}
            </button>
          </form>

          <div className="mt-7">
            <div className="mb-2 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[.12em] text-slate-400">
              Prototype logins <span className="h-px flex-1 bg-slate-200" /> <span className="normal-case tracking-normal text-slate-400">tap to fill, then Sign in</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DEMO.map((d, i) => (
                <motion.button key={d.username} type="button" title={d.who} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.05, ease: EASE }}
                  whileHover={{ y: -2 }} onClick={() => { setUsername(d.username); setPassword(d.password); setErr(null) }}
                  className={clsx('flex items-center gap-2.5 rounded-lg border bg-white px-2.5 py-2 text-left shadow-sm transition-colors',
                    username === d.username ? 'border-indigo-300' : 'border-slate-200 hover:border-slate-300')}>
                  <span className={clsx('flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-gradient-to-br text-white', d.tone)}><d.icon size={14} /></span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold leading-tight text-ink">{d.role}</div>
                    <div className="num truncate text-[10.5px] leading-tight text-slate-500">{d.username} · {d.password}</div>
                  </div>
                </motion.button>
              ))}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
              <span>Supplier companies:</span>
              {SUPPLIERS.map(([u, name]) => (
                <button key={u} type="button" onClick={() => { setUsername(u); setPassword('supplier@123'); setErr(null) }}
                  className={clsx('rounded-full border px-2 py-0.5 transition-colors', username === u ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-slate-200 hover:border-slate-300')}>
                  {name}
                </button>
              ))}
              <span className="num text-slate-400">· supplier@123</span>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- machinery */

function gearPath(teeth: number, outer: number, root: number, hole: number) {
  const step = (Math.PI * 2) / teeth
  const pts: string[] = []
  for (let i = 0; i < teeth; i++) {
    const a = i * step
    const p = (ang: number, r: number) => `${(Math.cos(ang) * r).toFixed(2)},${(Math.sin(ang) * r).toFixed(2)}`
    pts.push(p(a, root), p(a + step * 0.12, outer), p(a + step * 0.42, outer), p(a + step * 0.54, root))
  }
  return `M${pts.join('L')}Z M${hole},0 A${hole},${hole} 0 1,0 ${-hole},0 A${hole},${hole} 0 1,0 ${hole},0Z`
}

function Gear({ x, y, teeth, size, period, reverse, offset = 0, tone }: {
  x: number; y: number; teeth: number; size: number; period: number; reverse?: boolean; offset?: number; tone: string
}) {
  const outer = size, root = size - 9, hole = size * 0.22
  return (
    <g transform={`translate(${x} ${y})`}>
      <motion.g initial={{ rotate: offset }} animate={{ rotate: offset + (reverse ? -360 : 360) }} transition={{ duration: period, repeat: Infinity, ease: 'linear' }}>
        <path d={gearPath(teeth, outer, root, hole)} fill={`url(#${tone})`} fillRule="evenodd" stroke="rgba(165,180,252,.35)" strokeWidth={1} />
        <circle r={root * 0.62} fill="none" stroke="rgba(148,163,184,.18)" strokeWidth={1} />
        {Array.from({ length: 5 }).map((_, i) => (
          <line key={i} x1={0} y1={0} x2={Math.cos((i * 2 * Math.PI) / 5) * root * 0.62} y2={Math.sin((i * 2 * Math.PI) / 5) * root * 0.62} stroke="rgba(148,163,184,.16)" strokeWidth={6} strokeLinecap="round" />
        ))}
      </motion.g>
      <circle r={hole * 0.55} fill="#0b1430" stroke="rgba(165,180,252,.5)" />
    </g>
  )
}

/** Crank + connecting rod + piston, solved every frame (no keyframe fakery). */
function Piston({ x, y }: { x: number; y: number }) {
  const crank = useRef<SVGLineElement>(null)
  const pin = useRef<SVGCircleElement>(null)
  const rod = useRef<SVGLineElement>(null)
  const head = useRef<SVGGElement>(null)
  const r = 26, L = 92
  useAnimationFrame((t) => {
    const th = (t / 1000) * Math.PI * 2 * 0.9
    const px = r * Math.sin(th), py = -r * Math.cos(th)
    const hy = py - Math.sqrt(L * L - px * px)
    crank.current?.setAttribute('x2', String(px)); crank.current?.setAttribute('y2', String(py))
    pin.current?.setAttribute('cx', String(px)); pin.current?.setAttribute('cy', String(py))
    rod.current?.setAttribute('x1', String(px)); rod.current?.setAttribute('y1', String(py)); rod.current?.setAttribute('y2', String(hy))
    head.current?.setAttribute('transform', `translate(0 ${hy})`)
  })
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-34} y={-168} width={68} height={128} rx={6} fill="rgba(15,23,42,.6)" stroke="rgba(148,163,184,.25)" />
      {[0, 1, 2, 3].map((i) => <line key={i} x1={-40} x2={40} y1={-150 + i * 26} y2={-150 + i * 26} stroke="rgba(148,163,184,.12)" />)}
      <g ref={head}>
        <rect x={-28} y={-26} width={56} height={34} rx={4} fill="url(#steel)" stroke="rgba(199,210,254,.6)" />
        {[0, 1, 2].map((i) => <line key={i} x1={-28} x2={28} y1={-20 + i * 6} y2={-20 + i * 6} stroke="rgba(30,41,59,.55)" />)}
      </g>
      <line ref={rod} x1={0} y1={-r} x2={0} y2={-118} stroke="#a5b4fc" strokeWidth={8} strokeLinecap="round" />
      <circle r={r + 12} fill="rgba(15,23,42,.8)" stroke="rgba(148,163,184,.3)" />
      <line ref={crank} x1={0} y1={0} x2={0} y2={-r} stroke="#c4b5fd" strokeWidth={10} strokeLinecap="round" />
      <circle ref={pin} r={5} cx={0} cy={-r} fill="#f0abfc" />
      <circle r={6} fill="#e0e7ff" />
    </g>
  )
}

function GaugeDial({ x, y }: { x: number; y: number }) {
  const ticks = Array.from({ length: 21 })
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={78} fill="rgba(11,20,48,.7)" stroke="rgba(148,163,184,.25)" />
      <path d="M -62 36 A 72 72 0 1 1 62 36" fill="none" stroke="rgba(99,102,241,.25)" strokeWidth={6} strokeLinecap="round" />
      <motion.path d="M -62 36 A 72 72 0 1 1 62 36" fill="none" stroke="url(#arc)" strokeWidth={6} strokeLinecap="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: [0.15, 0.82, 0.55, 0.9, 0.15] }} transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }} />
      {ticks.map((_, i) => {
        const a = (-210 + i * 12) * (Math.PI / 180)
        const long = i % 5 === 0
        return <line key={i} x1={Math.cos(a) * 58} y1={Math.sin(a) * 58} x2={Math.cos(a) * (long ? 46 : 51)} y2={Math.sin(a) * (long ? 46 : 51)} stroke="rgba(199,210,254,.55)" strokeWidth={long ? 2 : 1} />
      })}
      <motion.g initial={{ rotate: -120 }} animate={{ rotate: [-120, 75, 20, 110, -120] }} transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}>
        <line x1={0} y1={0} x2={0} y2={-54} stroke="#f472b6" strokeWidth={3} strokeLinecap="round" />
      </motion.g>
      <circle r={7} fill="#e0e7ff" />
      <text y={40} textAnchor="middle" fontSize={10} fill="rgba(199,210,254,.6)" letterSpacing={2}>× 1000 KM</text>
    </g>
  )
}

function Machine() {
  return (
    <motion.svg initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.1, ease: EASE }}
      viewBox="0 0 800 600" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="g1" cx="35%" cy="30%"><stop offset="0" stopColor="#4f5fd6" /><stop offset="1" stopColor="#1e2a6b" /></radialGradient>
        <radialGradient id="g2" cx="35%" cy="30%"><stop offset="0" stopColor="#7c5ce0" /><stop offset="1" stopColor="#30217a" /></radialGradient>
        <radialGradient id="g3" cx="35%" cy="30%"><stop offset="0" stopColor="#3aa0d8" /><stop offset="1" stopColor="#123f6b" /></radialGradient>
        <linearGradient id="steel" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#e0e7ff" /><stop offset="1" stopColor="#8b9bd6" /></linearGradient>
        <linearGradient id="arc" x1="0" x2="1"><stop offset="0" stopColor="#38bdf8" /><stop offset="1" stopColor="#e879f9" /></linearGradient>
        <radialGradient id="glow"><stop offset="0" stopColor="rgba(99,102,241,.35)" /><stop offset="1" stopColor="rgba(99,102,241,0)" /></radialGradient>
      </defs>
      <circle cx={420} cy={250} r={260} fill="url(#glow)" />
      {/* Meshing gears: speed ratio follows the tooth count, the small gear is offset half a tooth. */}
      <Gear x={420} y={250} teeth={24} size={112} period={36} tone="g1" />
      <Gear x={420 + 160} y={250} teeth={12} size={60} period={18} reverse offset={15} tone="g2" />
      <Gear x={420 - 80} y={250 + 127} teeth={10} size={50} period={15} reverse offset={18} tone="g3" />
      <Piston x={225} y={300} />
      <GaugeDial x={640} y={420} />
      {/* scan line */}
      <motion.rect x={0} width={800} height={2} fill="rgba(125,211,252,.25)" initial={{ y: 40 }} animate={{ y: [40, 560, 40] }} transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }} />
    </motion.svg>
  )
}

function Blueprint() {
  return (
    <div className="absolute inset-0" style={{
      background: 'radial-gradient(1000px 700px at 55% 35%, #13204a 0%, #0a1230 55%, #060b1f 100%)',
    }}>
      <div className="absolute inset-0 opacity-[.22]" style={{
        backgroundImage: 'linear-gradient(rgba(148,163,184,.35) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,.35) 1px, transparent 1px)',
        backgroundSize: '40px 40px',
        maskImage: 'radial-gradient(ellipse at 50% 45%, black 30%, transparent 75%)',
      }} />
    </div>
  )
}

/** The role chain, with a pulse travelling from the showroom to the manufacturer. */
function Chain() {
  const steps = [{ icon: Store, label: 'Showroom' }, { icon: Wrench, label: 'Mechanic' }, { icon: Factory, label: 'Manufacturer' }, { icon: Boxes, label: 'Supplier' }]
  return (
    <div className="mt-6 flex items-center">
      {steps.map((s, i) => (
        <div key={s.label} className="flex flex-1 items-center last:flex-none">
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 + i * 0.12, ease: EASE }} className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[.07] text-indigo-200 ring-1 ring-white/10"><s.icon size={15} /></span>
            <span className="whitespace-nowrap text-[12px] font-medium text-slate-300">{s.label}</span>
          </motion.div>
          {i < steps.length - 1 && (
            <div className="relative mx-3 h-px flex-1 bg-white/10">
              <motion.span className="absolute -top-[3px] h-[7px] w-[7px] rounded-full bg-sky-300 shadow-[0_0_10px_#7dd3fc]"
                initial={{ left: '0%', opacity: 0 }} animate={{ left: ['0%', '100%'], opacity: [0, 1, 0] }}
                transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.47, repeatDelay: 0.5, ease: 'easeInOut' }} />
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
