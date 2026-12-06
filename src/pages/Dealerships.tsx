import { motion } from 'framer-motion'
import { Boxes, Building2, Mail, Phone, User } from 'lucide-react'
import { EASE, Panel, Pill } from '../components/ui'
import { type ClaimStage, STAGE_LABEL, api, inr } from '../lib/api'
import { useData } from '../lib/hooks'
import { STAGE_TONE } from './ClaimDesk'

/** Manufacturer: every dealership (what we reimbursed it) and every supplier (what it owes us and has paid). */
export default function Dealerships() {
  const { data } = useData(api.dealerships, [], 15000)
  return (
    <div className="flex flex-col gap-7">
    <Section title="Dealerships" sub="Claims they submitted and what we reimbursed them" />
    <div className="grid gap-5 lg:grid-cols-2">
      {(data ?? []).map((d, i) => (
        <motion.div key={d.code} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, ease: EASE }}>
          <Panel title={d.name} sub={`${d.city} · ${d.code}`} icon={<Building2 size={14} />} tone="sky"
            right={<span className="num text-[13px] font-semibold text-ink">{inr(d.reimbursed)}<span className="ml-1 text-[11px] font-normal text-mute">reimbursed</span></span>}>
            <div className="grid grid-cols-4 gap-3 px-4 pb-3">
              {[['In stock', d.in_stock], ['Sold', d.sold], ['Claims', d.claims], ['To verify', d.waiting_for_manufacturer]].map(([l, v]) => (
                <div key={l as string} className="rounded-lg bg-slate-50 px-3 py-2"><div className="text-[11px] text-mute">{l}</div><div className="num text-[18px] font-semibold text-ink">{v}</div></div>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 px-4 pb-3">
              {Object.entries(d.by_stage).map(([s, v]) => (
                <Pill key={s} tone={STAGE_TONE[s as ClaimStage]}>{STAGE_LABEL[s as ClaimStage] ?? s}: <span className="num">{v.claims}</span></Pill>
              ))}
            </div>
            <div className="flex items-center gap-4 border-t border-slate-100 px-4 py-2.5 text-[12px] text-mute">
              <span className="flex items-center gap-1.5"><User size={12} /> {d.contact_name}</span>
              <span className="num flex items-center gap-1.5"><Phone size={12} /> {d.phone}</span>
              {d.waiting_on_dealer > 0 && <Pill tone="warn" className="ml-auto">{d.waiting_on_dealer} question{d.waiting_on_dealer > 1 ? 's' : ''} open</Pill>}
            </div>
          </Panel>
        </motion.div>
      ))}
    </div>
    <Section title="Suppliers" sub="Recoveries we sent, what is waiting for their payment, and what they paid" />
    <Suppliers />
    </div>
  )
}

function Section({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="flex items-baseline gap-3">
      <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
      <span className="text-[12px] text-mute">{sub}</span>
    </div>
  )
}

function Suppliers() {
  const { data } = useData(api.supplierAccounts, [], 15000)
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {(data ?? []).map((s, i) => (
        <motion.div key={s.code} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, ease: EASE }}>
          <Panel title={s.supplier} sub={`${s.code} · ${s.claims} claim${s.claims === 1 ? '' : 's'} on its parts`} icon={<Boxes size={14} />} tone="ok"
            right={<span className="num text-[13px] font-semibold text-ink">{inr(s.paid)}<span className="ml-1 text-[11px] font-normal text-mute">paid</span></span>}>
            <div className="grid grid-cols-3 gap-3 px-4 pb-3">
              {([['Waiting for payment', inr(s.owed), s.owed_count], ['Paid', inr(s.paid), s.paid_count], ['Disputed', inr(s.disputed), s.disputed_count]] as const).map(([l, v, n]) => (
                <div key={l} className="rounded-lg bg-slate-50 px-3 py-2">
                  <div className="text-[11px] text-mute">{l}</div>
                  <div className="num text-[16px] font-semibold text-ink">{v}</div>
                  <div className="num text-[11px] text-mute">{n} recover{n === 1 ? 'y' : 'ies'}</div>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-4 border-t border-slate-100 px-4 py-2.5 text-[12px] text-mute">
              {s.contact_email && <span className="flex items-center gap-1.5"><Mail size={12} /> {s.contact_email}</span>}
              {s.recovery_pending > 0 && <Pill tone="warn">{inr(s.recovery_pending)} to review</Pill>}
              {s.disputed_count > 0 && <Pill tone="bad" className="ml-auto">{s.disputed_count} disputed</Pill>}
            </div>
          </Panel>
        </motion.div>
      ))}
    </div>
  )
}
