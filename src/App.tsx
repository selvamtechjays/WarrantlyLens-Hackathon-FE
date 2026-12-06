import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import { Boxes, Building2, CarFront, ClipboardList, Factory, FileStack, Gauge, LayoutDashboard, LogOut, Mic, Network, ScanSearch, Store, Wrench } from 'lucide-react'
import { Component, lazy, Suspense, useState, type ReactNode } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { EASE } from './components/ui'
import { type Role, type User, api, auth } from './lib/api'
import { useData } from './lib/hooks'
import Login from './pages/Login'

const AgentConsole = lazy(() => import('./pages/AgentConsole'))
const Workbench = lazy(() => import('./pages/Workbench'))
const ClaimDesk = lazy(() => import('./pages/ClaimDesk'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Vehicles = lazy(() => import('./pages/Vehicles'))
const Dealerships = lazy(() => import('./pages/Dealerships'))
const RecoveryDesk = lazy(() => import('./pages/RecoveryDesk'))
const Traceability = lazy(() => import('./pages/Traceability'))
const Impact = lazy(() => import('./pages/Impact'))
const SupplierDashboard = lazy(() => import('./pages/SupplierPortal').then((m) => ({ default: m.SupplierDashboard })))
const SupplierClaims = lazy(() => import('./pages/SupplierPortal').then((m) => ({ default: m.SupplierClaims })))

interface NavItem { to: string; label: string; icon: typeof Mic; title: string; sub: string; element: ReactNode }

// Each role sees only its own work; the agent behind the voice screen depends on the role.
const NAV: Record<Role, NavItem[]> = {
  showroom: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, title: 'Showroom dashboard', sub: 'Stock, claim tickets, free service vs customer-pay, reimbursements', element: <Dashboard role="showroom" /> },
    { to: '/desk', label: 'Service desk agent', icon: Mic, title: 'Service desk agent', sub: 'Book cars, open claim tickets, review mechanic reports and submit claims by voice', element: <AgentConsole kind="showroom" /> },
    { to: '/vehicles', label: 'Vehicles', icon: CarFront, title: 'Vehicles', sub: 'Stock and vehicle history: every booking, from the agent or this screen', element: <Vehicles /> },
    { to: '/tickets', label: 'Claim tickets', icon: ClipboardList, title: 'Claim tickets', sub: 'Mechanic report, agent analysis, then submit to the manufacturer or customer pays', element: <ClaimDesk who="showroom" /> },
  ],
  mechanic: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, title: 'My dashboard', sub: 'Services done, repeated part failures, outcomes of your reports', element: <Dashboard role="mechanic" /> },
    { to: '/workbench', label: 'Workbench', icon: Wrench, title: 'Workbench', sub: 'Report a claim ticket by voice; answer the showroom’s questions', element: <Workbench /> },
    { to: '/history', label: 'My reports', icon: FileStack, title: 'My reports', sub: 'Every failure report you filed and where it stands', element: <ClaimDesk who="mechanic" /> },
  ],
  manufacturer: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, title: 'Warranty operations', sub: 'Dealer claims, reimbursements, supplier recovery and failing batches', element: <Dashboard role="manufacturer" /> },
    { to: '/claims', label: 'Dealer claims', icon: Factory, title: 'Dealer claims', sub: 'Verify and reimburse, reject, or ask the dealership for more information', element: <ClaimDesk who="oem" /> },
    { to: '/agent', label: 'Operations agent', icon: Mic, title: 'Warranty operations agent', sub: 'Ask about claims, batches, suppliers and dealerships by voice', element: <AgentConsole kind="manufacturer" /> },
    { to: '/dealerships', label: 'Dealers & suppliers', icon: Building2, title: 'Dealerships and suppliers', sub: 'What we reimbursed each dealership, and what each supplier owes and has paid', element: <Dealerships /> },
    { to: '/recovery', label: 'Supplier recovery', icon: ScanSearch, title: 'Supplier recovery agent', sub: 'Claim → vehicle history → supplier → contract → human review', element: <RecoveryDesk /> },
    { to: '/trace', label: 'Batch trace', icon: Network, title: 'Batch traceability', sub: 'From a failed part to every vehicle in the same production batch', element: <Traceability /> },
    { to: '/impact', label: 'Impact & proof', icon: Gauge, title: 'Impact & proof', sub: 'Measured results from real evaluation runs', element: <Impact /> },
  ],
  supplier: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, title: 'Supplier dashboard', sub: 'Warranty claims from the manufacturer: to pay, paid and disputed', element: <SupplierDashboard /> },
    { to: '/recoveries', label: 'Warranty claims', icon: ClipboardList, title: 'Warranty claims', sub: 'Failed part, workshop evidence and contract terms; accept and pay or dispute', element: <SupplierClaims /> },
  ],
}

const ROLE_META: Record<Role, { label: string; icon: typeof Mic; tone: string }> = {
  showroom: { label: 'Showroom', icon: Store, tone: 'from-sky-500 to-indigo-500' },
  mechanic: { label: 'Mechanic', icon: Wrench, tone: 'from-amber-400 to-orange-500' },
  manufacturer: { label: 'Manufacturer', icon: Factory, tone: 'from-violet-500 to-fuchsia-500' },
  supplier: { label: 'Supplier', icon: Boxes, tone: 'from-emerald-500 to-teal-500' },
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <div className="text-base font-semibold text-bad">This screen hit an error</div>
        <div className="num max-w-xl text-xs text-mute">{this.state.error.message}</div>
        <button className="btn-ghost" onClick={() => this.setState({ error: null })}>Try again</button>
      </div>
    )
  }
}

function Sidebar({ user, nav, onLogout }: { user: User; nav: NavItem[]; onLogout: () => void }) {
  const { data: health } = useData(api.health, [], 15000)
  const meta = ROLE_META[user.role]
  return (
    <aside className="sidebar flex w-60 shrink-0 flex-col">
      <div className="flex h-16 items-center gap-2.5 border-b border-white/[.06] px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-400 to-violet-500 text-white shadow-lg shadow-indigo-900/40">
          <ScanSearch size={17} />
        </div>
        <div>
          <div className="text-[15px] font-semibold leading-none tracking-tight text-white">WarrantyLens</div>
          <div className="mt-1 text-[11px] text-slate-400">Agentic warranty desk</div>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-1 p-3">
        <div className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[.12em] text-slate-500">{meta.label}</div>
        {nav.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end className="group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium">
            {({ isActive }) => (
              <>
                {isActive && <motion.div layoutId="nav-active" className="absolute inset-0 rounded-lg bg-gradient-to-r from-indigo-500/25 to-indigo-500/5 ring-1 ring-inset ring-indigo-400/25" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
                <Icon size={17} className={clsx('relative transition-colors', isActive ? 'text-indigo-300' : 'text-slate-500 group-hover:text-slate-300')} />
                <span className={clsx('relative transition-colors', isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200')}>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="m-3 space-y-2 rounded-lg bg-white/[.04] p-3.5 text-[12px] ring-1 ring-white/[.06]">
        <div className="text-[10.5px] font-semibold uppercase tracking-[.12em] text-slate-500">System</div>
        <Status ok={!!health?.database} label="Database" />
        <Status ok={!!health?.gemini_configured} label={health?.live_model ?? 'Gemini'} />
      </div>
      <div className="flex items-center gap-2.5 border-t border-white/[.06] px-4 py-3">
        <span className={clsx('flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-white', meta.tone)}><meta.icon size={15} /></span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12.5px] font-medium text-white">{user.name}</div>
          <div className="truncate text-[11px] text-slate-400">{user.dealership_name ?? user.supplier_name ?? user.title}</div>
        </div>
        <button onClick={onLogout} title="Sign out" className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"><LogOut size={15} /></button>
      </div>
    </aside>
  )
}

function Status({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2 text-slate-300">
      <span className={clsx('h-2 w-2 rounded-full', ok ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-red-400')} />
      <span className="truncate">{label}</span>
    </div>
  )
}

function Header({ nav }: { nav: NavItem[] }) {
  const location = useLocation()
  const item = nav.find((n) => n.to === location.pathname) ?? nav[0]
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-6 border-b border-slate-200/70 bg-white/60 px-8 backdrop-blur">
      <AnimatePresence mode="wait">
        <motion.div key={item.to} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }} className="min-w-0">
          <h1 className="truncate text-[17px] font-semibold tracking-tight">{item.title}</h1>
          <p className="truncate text-[12.5px] text-mute">{item.sub}</p>
        </motion.div>
      </AnimatePresence>
    </header>
  )
}

export default function App() {
  const location = useLocation()
  const [session, setSession] = useState(auth.get())
  if (!session) return <Login onLogin={setSession} />
  const nav = NAV[session.user.role] ?? []
  const logout = () => { auth.clear(); setSession(null) }
  return (
    <motion.div className="flex h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
      <Sidebar user={session.user} nav={nav} onLogout={logout} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header nav={nav} />
        <main className="min-h-0 flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              className="mx-auto h-full max-w-[1600px] px-8 py-6"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.28, ease: EASE }}
            >
              <ErrorBoundary>
                <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-mute">Loading…</div>}>
                  <Routes location={location}>
                    {nav.map((n) => <Route key={n.to} path={n.to} element={n.element} />)}
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </ErrorBoundary>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </motion.div>
  )
}
