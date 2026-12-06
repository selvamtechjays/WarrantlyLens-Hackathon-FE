// Demo Replay: scripted conversations that drive the REAL backend tools (rules, DB, audit trail) without
// spending Gemini credits. Agent lines that depend on tool output are built from the actual tool results,
// so every number on screen is the backend's number.

type Args = Record<string, unknown>
export interface ReplayStep {
  speaker?: string
  // The replay stops here until the person presses Submit under the analysis (human in the loop): nothing is saved before.
  submit?: boolean
  // Args may depend on the previous tool result (e.g. the claim number the backend just returned).
  tools?: { name: string; args: Args | ((last: Record<string, any>) => Args) }[]
  agent?: string | ((lastResult: Record<string, any>) => string)
}
export interface ReplayScript { title: string; steps: ReplayStep[] }

const history = (r: Record<string, any>) => {
  const v = r?.vehicle_history
  if (!v) return ''
  const claims = v.previous_claims?.length ? ` ${v.previous_claims.length} earlier claim(s).` : ' No earlier claims.'
  return `${v.model}, ${v.customer_name}, ${v.warranty_plan ? `warranty till ${v.warranty_until}` : 'no warranty'}.${claims} `
}

/** Showroom: a customer books a car by model, then a customer problem becomes a claim ticket. */
export const SHOWROOM_REPLAY: ReplayScript = {
  title: 'Booking by model, then a claim ticket',
  steps: [
    {
      speaker: 'Customer name is Selvam, he booked the Aurora Sedan, blue colour. Phone 98400 55555.',
      tools: [{ name: 'capture_sale', args: { customer_name: 'Selvam', model: 'Aurora Sedan', colour: 'blue', customer_phone: '9840055555' } }],
      agent: (r) => r?.readback_script ?? r?.error ?? 'Booking ready. Correct?',
    },
    {
      submit: true,
      agent: (r) => r?.confirmation_script ?? r?.error ?? 'Saved.',
    },
    {
      speaker: 'Next customer, TN 09 AB 1234. Starter not cranking, only a clicking sound. Odometer 43,000.',
      tools: [
        { name: 'lookup_vehicle', args: { vehicle_identifier: 'TN09AB1234' } },
        { name: 'capture_job_card', args: { vehicle_identifier: 'TN09AB1234', complaint: 'Starter not cranking, clicking sound', odometer_km: 43000 } },
      ],
      agent: (r) => (r?.readback_script ? history(r) + r.readback_script : r?.error ?? 'Ticket ready. Correct?'),
    },
    {
      submit: true,
      agent: (r) => r?.confirmation_script ?? r?.error ?? 'Saved.',
    },
  ],
}

const verdictLine = (r: Record<string, any>) => {
  const t = r?.ticket
  if (!t) return r?.next_step ?? r?.error ?? 'Nothing is waiting.'
  const v = { WARRANTY: 'free under warranty', CUSTOMER_PAY: 'not covered, the customer pays', NEED_INFO: 'more information is needed' }[t.verdict as string] ?? t.verdict
  const checks = t.checks ? ` Against the warranty contract ${t.checks.length - (t.failed_checks?.length ?? 0)} of ${t.checks.length} checks passed${t.failed_checks?.length ? ` (failed: ${t.failed_checks.join(', ')})` : ''}.` : ''
  return `${t.claim_number}: ${t.mechanic ?? 'the mechanic'} found ${t.failure.toLowerCase()} on the ${String(t.part).toLowerCase()}.${checks} Analysis: ${v}${t.verdict_reasons?.length ? ` (${t.verdict_reasons[0]})` : ''}.`
}

/** Showroom: read the mechanic's report and the agent's verdict, then act on it. */
export const SHOWROOM_REVIEW_REPLAY: ReplayScript = {
  title: "Review the mechanic's report and decide",
  steps: [
    {
      speaker: 'What did the mechanic report? Is it free or paid?',
      tools: [{ name: 'review_ticket', args: {} }],
      agent: verdictLine,
    },
    {
      speaker: 'Okay, if it is covered submit it to the manufacturer, otherwise customer pays.',
      tools: [{ name: 'prepare_ticket_action', args: (r) => ({ ticket_ref: r?.ticket?.claim_number ?? '', action: r?.ticket?.verdict === 'CUSTOMER_PAY' ? 'CUSTOMER_PAY' : 'SUBMIT', note: r?.ticket?.verdict === 'NEED_INFO' ? 'Checked with the customer: no earlier repair.' : undefined }) }],
      agent: (r) => r?.readback_script ?? r?.error ?? 'Ready. Correct?',
    },
    {
      submit: true,
      agent: (r) => r?.confirmation_script ?? r?.error ?? 'Done.',
    },
  ],
}

/** Mechanic: answer the showroom's question. */
export const MECHANIC_INFO_REPLAY: ReplayScript = {
  title: "Answer the showroom's question",
  steps: [
    {
      speaker: 'Any questions from the showroom?',
      tools: [{ name: 'list_info_requests', args: {} }],
      agent: (r) => r?.requests?.length ? `${r.requests[0].claim_number}: ${r.requests[0].question}` : 'No questions are waiting.',
    },
    {
      speaker: 'No, it was the original starter, never removed. Seals were intact.',
      tools: [{ name: 'prepare_info_answer', args: (r) => ({ claim_number: r?.requests?.[0]?.claim_number ?? '', answer: 'Original starter, never removed before; seals intact.' }) }],
      agent: (r) => r?.readback_script ?? r?.error ?? 'Send it?',
    },
    {
      submit: true,
      agent: (r) => r?.confirmation_script ?? r?.error ?? 'Sent.',
    },
  ],
}

const inrSay = (n: number | null | undefined) => `₹${Math.round(n ?? 0).toLocaleString('en-IN')}`

/** Manufacturer: verify a dealer claim and reimburse, then supplier recovery step by step: trace, contract, decide. */
export const MANUFACTURER_PROCESS_REPLAY: ReplayScript = {
  title: 'Verify, reimburse, recover from supplier',
  steps: [
    {
      speaker: 'Any dealer claims to verify?',
      tools: [{ name: 'review_dealer_claim', args: {} }],
      agent: (r) => {
        if (!r?.found) return r?.next_step ?? r?.error ?? 'Nothing is waiting.'
        const passed = r.checks.filter((c: any) => c.ok).length
        return `${r.claim_number} from ${r.dealership}: ${r.part}, ${r.failure.toLowerCase()}, ${inrSay(r.amount)}. ${passed} of ${r.checks.length} checks passed${r.failed_checks.length ? `, failed: ${r.failed_checks.join(', ')}` : ''}. I recommend ${String(r.recommendation).toLowerCase().replace('_', ' ')}. Approve, reject, or ask the dealership?`
      },
    },
    {
      speaker: 'Okay, approve it.',
      tools: [{ name: 'prepare_claim_decision', args: (r) => ({ claim_number: r?.claim_number ?? '', action: 'APPROVE', note: r?.failed_checks?.length ? 'Checked the photos and job card; genuine failure.' : undefined }) }],
      agent: (r) => r?.readback_script ?? r?.error ?? 'Ready. Correct?',
    },
    {
      submit: true,
      agent: (r) => r?.confirmation_script ?? r?.error ?? 'Done.',
    },
    {
      speaker: 'Yes, trace the supplier.',
      tools: [{ name: 'trace_supplier', args: (r) => ({ claim_number: r?.claim_number ?? '' }) }],
      agent: (r) => r?.error ?? (r?.supplier
        ? `${r.component} from ${r.supplier}, batch ${r.batch_code}, fitted ${r.fitted_on}.${r.batch ? ` In that batch ${r.batch.vehicles_failed} of ${r.batch.vehicles_fitted} cars failed.` : ''}${r.already_recovered ? ' This repair was already recovered.' : ''} Checking the contract.`
        : 'The part could not be traced to a supplier.'),
    },
    {
      speaker: 'Check the contract.',
      tools: [{ name: 'check_supplier_contract', args: (r) => ({ claim_number: r?.claim_number ?? '' }) }],
      agent: (r) => r?.error ?? `${r.recommendation.explanation} Recommendation: ${r.recommendation.decision.toLowerCase().replace('_', ' ')}. Shall I?`,
    },
    {
      speaker: 'Go with the recommendation.',
      tools: [{ name: 'prepare_recovery_decision', args: (r) => ({ claim_number: r?.claim_number ?? '', decision: r?.recommendation?.decision ?? 'RECOVER',
        note: r?.recommendation?.decision === 'NEEDS_INFO' ? 'Please send the failed part photo and job card.' : undefined }) }],
      agent: (r) => r?.readback_script ?? r?.error ?? 'Ready. Correct?',
    },
    {
      submit: true,
      agent: (r) => r?.confirmation_script ?? r?.error ?? 'Sent.',
    },
  ],
}
/** Manufacturer: operations questions over claims, batches, suppliers and dealerships. */
export const MANUFACTURER_REPLAY: ReplayScript = {
  title: 'Warranty operations questions',
  steps: [
    {
      speaker: 'How many dealer claims are waiting for us?',
      tools: [{ name: 'claims_overview', args: {} }],
      agent: (r) => {
        const w = r?.by_stage?.WITH_MANUFACTURER, q = r?.by_stage?.INFO_FROM_DEALER
        return `${w?.claims ?? 0} claim(s) waiting for verification, worth ₹${Math.round(w?.amount ?? 0).toLocaleString('en-IN')}. ${q?.claims ?? 0} waiting on a dealership's answer.`
      },
    },
    {
      speaker: 'Which starter motor batch is failing?',
      tools: [{ name: 'batch_risk', args: { part: 'starter' } }],
      agent: (r) => {
        const b = r?.batches?.[0]
        return b ? `Batch ${b.batch_code} from ${b.supplier_name}: ${b.vehicles_failed} of ${b.vehicles_fitted} vehicles failed, ${Math.round(b.failure_rate * 100)} percent.` : 'No starter batch is failing.'
      },
    },
    {
      speaker: 'And how is Chennai dealership doing?',
      tools: [{ name: 'dealership_summary', args: { dealership: 'Chennai' } }],
      agent: (r) => {
        const d = r?.dealerships?.[0]
        return d ? `${d.name}: ${d.sold} vehicles sold, ${d.claims} claims, ${d.waiting_for_manufacturer} waiting for us, ₹${Math.round(d.reimbursed).toLocaleString('en-IN')} reimbursed.` : 'Not found.'
      },
    },
  ],
}

/** Mechanic: diagnosis scripts per job-card vehicle (vehicle and odometer come pre-filled from the job card). */
/** The supplier's part checks the agent still has to ask, in one sentence. */
const askChecks = (r: Record<string, any>) => {
  const req: { key: string; question: string }[] = r?.part_checks?.required ?? []
  const missing: string[] = r?.part_checks?.missing ?? []
  const qs = req.filter((q) => missing.includes(q.key)).map((q) => q.question)
  return qs.length ? `The supplier needs a few checks for this part. ${qs.join(' ')}` : (r?.readback?.readback_script ?? r?.next_step ?? 'Details ready. Correct?')
}
const readback = (r: Record<string, any>) => r?.readback?.readback_script ?? r?.next_step ?? r?.error ?? 'Details ready. Correct?'

const MECHANIC_REPLAYS: Record<string, ReplayScript> = {
  TN09AB1234: {
    title: 'Tanglish diagnosis with a spoken correction',
    steps: [
      {
        speaker: 'Starter motor replace pannen, odometer 42,000… illa illa, 43,000 km.',
        tools: [
          { name: 'capture_claim_details', args: { part_description: 'starter motor', odometer_km: 42000, spoken_language: 'Tanglish', extraction_confidence: 0.9 } },
          { name: 'capture_claim_details', args: { odometer_km: 43000 } },
        ],
        agent: 'Seri, 43,000 km note pannen. Starter motor-ku enna aachu?',
      },
      {
        speaker: 'Brushes ellam worn out aayiduchu, crank aagala.',
        tools: [{ name: 'capture_claim_details', args: { failure_description: 'Worn out brushes, not cranking', cause_category: 'PREMATURE_WEAR', repair_action: 'REPLACED' } }],
        agent: askChecks,
      },
      {
        speaker: 'Clicking sound mattum, crank aagala. Brushes worn. Battery 12.5 volt irundhuchu. Seal intact, munnadi open pannala.',
        tools: [{ name: 'capture_claim_details', args: { part_evidence: [
          { item: 'symptom', value: 'Clicking, no crank' }, { item: 'failure_mode', value: 'Brushes worn' },
          { item: 'battery_voltage', value: '12.5 V' }, { item: 'seal_intact', value: 'Yes, never opened' }] } }],
        agent: readback,
      },
      {
        submit: true,
        agent: (r) => r?.confirmation_script ?? r?.error ?? 'Claim recorded.',
      },
    ],
  },
  KA05EF9012: {
    title: 'Alternator failure outside the warranty period',
    steps: [
      {
        speaker: 'Alternator is not charging the battery. Regulator burnt, I replaced the alternator.',
        tools: [{ name: 'capture_claim_details', args: { part_description: 'alternator', failure_description: 'Not charging, regulator burnt', cause_category: 'ELECTRICAL_FAULT', spoken_language: 'English', extraction_confidence: 0.95 } }],
        agent: askChecks,
      },
      {
        speaker: 'Battery light was on. Charging voltage 12.1 at idle. The regulator failed. No water or oil on it.',
        tools: [{ name: 'capture_claim_details', args: { part_evidence: [
          { item: 'symptom', value: 'Battery light on' }, { item: 'charging_voltage', value: '12.1 V at idle' },
          { item: 'failure_mode', value: 'Regulator' }, { item: 'water_ingress', value: 'No' }] } }],
        agent: readback,
      },
      {
        submit: true,
        agent: (r) => r?.confirmation_script ?? r?.error ?? 'Claim recorded.',
      },
    ],
  },
  MH12CD5678: {
    title: 'Hinglish repeat failure caught as a duplicate',
    steps: [
      {
        speaker: 'Clutch plate phir se slip kar raha hai, plate ghis gaya, lining 0.8 mm bacha. Oil nahi hai, normal use. Replace kiya.',
        tools: [{ name: 'capture_claim_details', args: { part_description: 'clutch plate', failure_description: 'Clutch slipping, plate worn', cause_category: 'PREMATURE_WEAR', spoken_language: 'Hinglish', extraction_confidence: 0.85,
          part_evidence: [{ item: 'symptom', value: 'Slipping' }, { item: 'lining_mm', value: '0.8' }, { item: 'oil_contamination', value: 'No' }, { item: 'usage', value: 'Normal use' }] } }],
        agent: (r) => (r?.readback?.blocked
          ? `Yeh duplicate hai: claim ${r.readback.existing_claim?.claim_number} pehle se hai. Naya claim file nahi hoga.`
          : r?.readback?.readback_script ?? 'Details ready. Sahi hai?'),
      },
    ],
  },
}

export function mechanicReplay(registration: string | null | undefined): ReplayScript | null {
  return (registration && MECHANIC_REPLAYS[registration]) || null
}
