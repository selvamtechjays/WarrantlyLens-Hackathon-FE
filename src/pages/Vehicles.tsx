import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import { CarFront, Check, KeyRound, Pencil, Search, ShieldCheck, Warehouse, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EASE, Empty, Kpi, Panel, Pill, Stagger } from '../components/ui'
import { type VehicleRow, api } from '../lib/api'
import { useData } from '../lib/hooks'

/** Showroom: cars in stock and the vehicle (purchase) history. Bookings by voice land here too. */
export default function Vehicles() {
  const [view, setView] = useState<'sold' | 'stock'>('sold')
  const [q, setQ] = useState('')
  const { data: rows, refresh } = useData(() => api.vehicles('all'), [], 8000)
  const [booking, setBooking] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)

  const sold = useMemo(() => (rows ?? []).filter((v) => v.sold), [rows])
  const stock = useMemo(() => (rows ?? []).filter((v) => !v.sold), [rows])
  const list = (view === 'sold' ? sold : stock).filter((v) => {
    const k = q.trim().toLowerCase()
    return !k || [v.customer_name, v.registration_number, v.vin, v.model, v.colour].some((x) => x?.toLowerCase().includes(k))
  })
  const monthStart = new Date(); monthStart.setDate(1)
  const models = Object.entries(stock.reduce<Record<string, number>>((a, v) => ({ ...a, [v.model]: (a[v.model] ?? 0) + 1 }), {}))

  return (
    <div className="flex flex-col gap-5">
      <Stagger className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi icon={<Warehouse size={16} />} label="In stock" value={stock.length} tone="cyan" foot={models.map(([m, n]) => `${n} ${m}`).join(' · ') || 'No stock'} />
        <Kpi icon={<KeyRound size={16} />} label="Sold this month" value={sold.filter((v) => v.sale_date && new Date(v.sale_date) >= monthStart).length} tone="ok" foot="Warranty started on sale" />
        <Kpi icon={<CarFront size={16} />} label="Customers" value={sold.length} tone="violet" foot="Vehicle history" />
        <Kpi icon={<ShieldCheck size={16} />} label="Under warranty" value={sold.filter((v) => v.warranty_until && new Date(v.warranty_until) >= new Date()).length} tone="warn" foot="Standard 3 years / 1,00,000 km" />
      </Stagger>

      <Panel title={view === 'sold' ? 'Vehicle history' : 'Stock'} sub={view === 'sold' ? 'Every sale, newest first: from the voice agent or this screen' : 'Unsold cars at this showroom'}
        icon={view === 'sold' ? <CarFront size={14} /> : <Warehouse size={14} />} tone="sky"
        right={
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className="field !w-56 !py-1.5 pl-8 text-[12.5px]" placeholder="Customer, registration, VIN" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-[12px] font-medium">
              {(['sold', 'stock'] as const).map((t) => (
                <button key={t} onClick={() => setView(t)} className="relative rounded-md px-2.5 py-1">
                  {view === t && <motion.span layoutId="veh-tab" className="absolute inset-0 rounded-md bg-white shadow-sm" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                  <span className={clsx('relative', view === t ? 'text-ink' : 'text-mute')}>{t === 'sold' ? 'Sold' : 'In stock'} <span className="num">{t === 'sold' ? sold.length : stock.length}</span></span>
                </button>
              ))}
            </div>
          </div>
        }>
        <div className="overflow-x-auto px-2 pb-2">
          <table className="w-full text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-mute">
                {view === 'sold'
                  ? ['Customer', 'Vehicle', 'Registration', 'Purchased', 'Warranty until', ''].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)
                  : ['Model', 'Colour', 'VIN', 'Built', ''].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false}>
                {list.map((v, i) => view === 'sold'
                  ? <SoldRow key={v.vin} v={v} i={i} editing={editing === v.vin} onEdit={() => setEditing(editing === v.vin ? null : v.vin)} onSaved={() => { setEditing(null); refresh() }} />
                  : <StockRow key={v.vin} v={v} i={i} booking={booking === v.vin} onBook={() => setBooking(booking === v.vin ? null : v.vin)} onSaved={() => { setBooking(null); setView('sold'); refresh() }} />)}
              </AnimatePresence>
            </tbody>
          </table>
          {!list.length && <Empty icon={<CarFront size={22} className="text-slate-300" />}>{q ? 'No match.' : view === 'sold' ? 'No sales yet.' : 'No stock.'}</Empty>}
        </div>
      </Panel>
    </div>
  )
}

/** Sold today: highlighted so a booking made by voice is easy to spot. */
function fresh(v: VehicleRow) {
  const d = new Date()
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return v.sale_date === today
}

function SoldRow({ v, i, editing, onEdit, onSaved }: { v: VehicleRow; i: number; editing: boolean; onEdit: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ customer_name: v.customer_name ?? '', customer_phone: v.customer_phone ?? '', registration_number: v.registration_number ?? '' })
  const [err, setErr] = useState<string | null>(null)
  const save = async () => {
    try { await api.editVehicle(v.vin, f); onSaved() } catch (e) { setErr((e as Error).message.replace(/^\d+: /, '')) }
  }
  return (
    <>
      <motion.tr layout initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.02, ease: EASE }}
        className={clsx('border-b border-slate-50 transition-colors hover:bg-slate-50/70', fresh(v) && 'bg-emerald-50/50')}>
        <td className="px-3 py-2.5"><div className="font-medium text-ink">{v.customer_name}</div><div className="num text-[11px] text-mute">{v.customer_phone ?? ''}</div></td>
        <td className="px-3 py-2.5"><div className="text-ink">{v.model} {v.variant}</div><div className="text-[11px] text-mute">{v.colour ?? ''}</div></td>
        <td className="num px-3 py-2.5">{v.registration_number ?? <Pill tone="warn">To follow</Pill>}</td>
        <td className="num px-3 py-2.5">{v.sale_date}{fresh(v) && <Pill tone="ok" className="ml-2">New</Pill>}</td>
        <td className="num px-3 py-2.5">{v.warranty_until ?? '—'}</td>
        <td className="px-3 py-2.5 text-right"><button onClick={onEdit} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink" title="Edit"><Pencil size={14} /></button></td>
      </motion.tr>
      {editing && (
        <tr className="bg-slate-50/60">
          <td colSpan={6} className="px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input className="field !w-52 !py-1.5" value={f.customer_name} onChange={(e) => setF({ ...f, customer_name: e.target.value })} placeholder="Customer name" />
              <input className="field !w-40 !py-1.5" value={f.customer_phone} onChange={(e) => setF({ ...f, customer_phone: e.target.value })} placeholder="Phone" />
              <input className="field num !w-40 !py-1.5" value={f.registration_number} onChange={(e) => setF({ ...f, registration_number: e.target.value })} placeholder="Registration" />
              <button className="btn-primary !py-1.5" onClick={save}><Check size={14} /> Save</button>
              <button className="btn-ghost !py-1.5" onClick={onEdit}><X size={14} /></button>
              {err && <span className="text-[12px] text-bad">{err}</span>}
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

function StockRow({ v, i, booking, onBook, onSaved }: { v: VehicleRow; i: number; booking: boolean; onBook: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ customer_name: '', customer_phone: '', registration_number: '' })
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true); setErr(null)
    try { await api.sellVehicle(v.vin, f); onSaved() } catch (e) { setErr((e as Error).message.replace(/^\d+: /, '')) } finally { setBusy(false) }
  }
  return (
    <>
      <motion.tr layout initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.02, ease: EASE }} className="border-b border-slate-50 hover:bg-slate-50/70">
        <td className="px-3 py-2.5 font-medium text-ink">{v.model} {v.variant}</td>
        <td className="px-3 py-2.5">{v.colour ?? '—'}</td>
        <td className="num px-3 py-2.5 text-[11.5px]">{v.vin}</td>
        <td className="num px-3 py-2.5">{v.build_date}</td>
        <td className="px-3 py-2.5 text-right"><button className="btn-ghost !py-1 text-[12px]" onClick={onBook}><KeyRound size={13} /> Book</button></td>
      </motion.tr>
      {booking && (
        <tr className="bg-indigo-50/40">
          <td colSpan={5} className="px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input autoFocus className="field !w-52 !py-1.5" value={f.customer_name} onChange={(e) => setF({ ...f, customer_name: e.target.value })} placeholder="Customer name" />
              <input className="field !w-40 !py-1.5" value={f.customer_phone} onChange={(e) => setF({ ...f, customer_phone: e.target.value })} placeholder="Phone" />
              <input className="field num !w-40 !py-1.5" value={f.registration_number} onChange={(e) => setF({ ...f, registration_number: e.target.value })} placeholder="Registration (optional)" />
              <button className="btn-primary !py-1.5" disabled={busy || f.customer_name.trim().length < 2} onClick={save}><Check size={14} /> {busy ? 'Booking…' : 'Record sale'}</button>
              <button className="btn-ghost !py-1.5" onClick={onBook}><X size={14} /></button>
              {err && <span className="text-[12px] text-bad">{err}</span>}
            </div>
          </td>
        </tr>
      )}
    </>
  )
}
