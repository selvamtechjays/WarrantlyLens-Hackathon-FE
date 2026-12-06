// Typed client for the WarrantyLens FastAPI backend.
// VITE_API_URL (build time) points at a separately deployed backend; empty = same origin (Vite proxy in dev).

const ORIGIN = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/+$/, '')
export const API = '/api/v1'
export const WS_BASE = ORIGIN
  ? `${ORIGIN.replace(/^http/, 'ws')}${API}`
  : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${API}`

export type Role = 'showroom' | 'mechanic' | 'manufacturer' | 'supplier'
export interface User {
  username: string; name: string; role: Role; roles: Role[]; title: string; mechanic_code: string | null
  dealership: string | null; dealership_name?: string; supplier?: string | null; supplier_name?: string
}

const AUTH_KEY = 'wl.auth'
export const auth = {
  get: (): { token: string; user: User } | null => {
    try { return JSON.parse(localStorage.getItem(AUTH_KEY) ?? 'null') } catch { return null }
  },
  set: (v: { token: string; user: User }) => localStorage.setItem(AUTH_KEY, JSON.stringify(v)),
  clear: () => localStorage.removeItem(AUTH_KEY),
  token: () => auth.get()?.token ?? '',
}

/** WebSocket URL with the login token (browsers cannot set headers on a WebSocket). */
export const wsUrl = (path: string, params: Record<string, string | undefined> = {}) => {
  const q = new URLSearchParams({ token: auth.token() })
  Object.entries(params).forEach(([k, v]) => { if (v) q.set(k, v) })
  return `${WS_BASE}${path}?${q}`
}

function headers(extra?: Record<string, string>): Record<string, string> {
  const token = auth.token()
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(ORIGIN + (path.startsWith('/') && !path.startsWith(API) && path !== '/health' ? API + path : path), {
    ...init,
    headers: headers(init?.headers as Record<string, string>),
  })
  if (r.status === 401 && !path.startsWith('/auth/login')) {
    // Session expired or signed out elsewhere: back to the login screen.
    auth.clear()
    window.location.replace('/')
  }
  if (!r.ok) {
    let detail = r.statusText
    try { detail = (await r.json()).detail ?? detail } catch { /* not json */ }
    throw new Error(`${r.status}: ${detail}`)
  }
  return (r.status === 204 ? undefined : await r.json()) as T
}

// ------------------------------------------------------------------ types
export interface Health { status: string; database: boolean; gemini_configured: boolean; live_model: string }
export interface Mechanic { employee_code: string; full_name: string; workshop: string; preferred_language: string }

export interface Summary {
  currency: string
  claims: { total: number; filed: number; pending_review: number; rejected: number; voided: number; captured_by_voice: number }
  autonomy: { handled_without_human_help: number; share_handled_without_human_help: number | null }
  errors_caught: { total: number; claims_with_exceptions: number; corrections_captured: number; clarifications_requested: number; submissions_blocked: number }
  time_per_claim_seconds: number | null
  languages_handled: string[]
  latency: { turns: number; average_first_audio_ms: number | null }
  cost: { estimated_cost_per_claim_inr: string | null; basis: string }
  supplier_recovery: { pending_approval_count: number; amount_recoverable: string; submitted_count: number; amount_submitted_to_suppliers: string; rejected_count: number }
  pending_approvals: number
}

export interface Approval {
  id: string; request_type: string; status: string; priority: number; reasons: string[]; summary: string; amount: string
  claim_number: string; claim_status: string; recovery_number: string | null; created_at: string
}

export interface AgentEvent {
  id: number; occurred_at: string; event_type: string; actor: string; voice_session_id: string | null
  claim_id: string | null; tool_name: string | null; latency_ms: number | null; message: string; payload: Record<string, unknown> | null
}

export interface Claim {
  claim_number: string; status: string; registration_number: string; vehicle_model: string; part_name: string; part_number: string
  supplier_name: string; batch_code: string; mechanic_name: string; repair_date: string; odometer_km: number; failure_description: string
  cause_category: string; spoken_language: string | null; extraction_confidence: number | null; claim_amount: string
  exception_reasons: string[]; created_at: string; filed_at: string | null; part_cost: string; labour_cost: string; source: string
  recovery: { recovery_number: string; status: string; recoverable_amount: string; supplier_name: string | null; supplier_note: string | null; payment_reference: string | null } | null
  stage: ClaimStage; job_number: string | null; complaint: string | null; customer_name: string | null; vin: string | null; sale_date: string | null
  dealer_decided_by: string | null; dealer_decided_at: string | null; dealer_note: string | null
  oem_decided_by: string | null; oem_decided_at: string | null; oem_note: string | null
  reimbursed_amount: string | null; reimbursed_at: string | null
  verdict: Verdict | null; verdict_reasons: string[]; info_thread: InfoMessage[]
  dealership_code: string | null; dealership_name: string | null
  part_evidence: Record<string, string>; status_label: string | null
}
export interface WarrantyContract { plan: string | null; valid_till: string | null; km_limit: number | null; excluded_parts: string[]; excluded_causes: string[] }
export interface Evidence { key: string; label: string; value: string | null }
export type ClaimDetail = Claim & { validation_snapshot: Record<string, any>; checks?: ClaimCheck[]; warranty_contract?: WarrantyContract | null }
export type ClaimStage = 'AWAITING_DEALER' | 'INFO_FROM_MECHANIC' | 'WITH_MANUFACTURER' | 'INFO_FROM_DEALER' | 'REIMBURSED'
  | 'CUSTOMER_PAY' | 'REJECTED' | 'VOIDED'
export type Verdict = 'WARRANTY' | 'CUSTOMER_PAY' | 'NEED_INFO'
export interface InfoMessage { from: AgentKind; to: AgentKind; by: string; text: string; kind: 'question' | 'answer'; at: string }
export type DealerAction = 'SUBMIT' | 'CUSTOMER_PAY' | 'ASK_MECHANIC' | 'ANSWER'
export type OemAction = 'APPROVE' | 'REJECT' | 'ASK_DEALER'

export interface JobCard {
  job_number: string; status: 'OPEN' | 'DIAGNOSED' | 'CLOSED'; complaint: string; odometer_km: number | null; opened_by: string; created_at: string
  registration_number: string; model: string; variant: string | null; customer_name: string; sale_date: string | null
  claim: { claim_number: string; stage: ClaimStage; verdict: Verdict | null } | null
}

/** A vehicle in the showroom's stock or its purchase history. */
export interface VehicleRow {
  vin: string; registration_number: string | null; model: string; variant: string | null; colour: string | null; build_date: string
  sold: boolean; sale_date: string | null; customer_name: string | null; customer_phone: string | null; odometer_km: number
  warranty_plan: string | null; warranty_until: string | null; dealership: string | null; updated_at: string
}

export interface Dealership {
  code: string; name: string; city: string; contact_name: string; phone: string; in_stock: number; sold: number; claims: number
  waiting_for_manufacturer: number; waiting_on_dealer: number; reimbursed: number; customer_pay: number
  by_stage: Record<string, { claims: number; amount: number }>
}

/** Manufacturer's ledger per supplier: recoveries sent and waiting for its payment, paid, disputed. */
export interface SupplierAccount {
  supplier: string; code: string; contact_email: string | null; claims: number; claim_cost: number
  owed: number; owed_count: number; paid: number; paid_count: number; disputed: number; disputed_count: number
  recovered: number; recovery_pending: number; contracts: string[]
}

export interface ClaimBrief {
  claim_number: string; job_number: string | null; registration_number: string; model: string; customer_name: string | null
  part: string | null; mechanic: string | null; stage: ClaimStage; verdict: Verdict | null; amount: number; created_at: string
}
export interface PartFailure { part: string; count: number; models: string[]; amount: number }
export interface RoleDashboard {
  role: Role; recent: ClaimBrief[]; by_stage: Record<string, number>; by_verdict?: Record<string, number>
  // mechanic
  services_done?: number; open_job_cards?: number; questions_waiting?: number; warranty_value?: number
  monthly?: { month: string; count: number }[]; repeated_failures?: PartFailure[]
  // showroom
  in_stock?: number; sold_this_month?: number; open_tickets?: number; awaiting_decision?: number; with_mechanic?: number
  manufacturer_questions?: number; with_manufacturer?: number; reimbursed?: number; customer_pay?: number
  part_failures?: PartFailure[]; mechanics?: { mechanic: string; reports: number }[]
  // manufacturer
  waiting_for_us?: number; waiting_amount?: number; waiting_on_dealers?: number; recovered?: number; rejected?: number
  dealerships?: Dealership[]; batches?: BatchRow[]
  supplier_paid?: number; supplier_owed?: number; supplier_disputed?: number; suppliers?: SupplierAccount[]
}

export interface BatchRow {
  part_number: string; part_name: string; supplier_code: string; supplier_name: string; batch_code: string
  vehicles_fitted: number; vehicles_failed: number; failure_rate: number; average_km_at_failure: number | null
}

export interface BatchTrace {
  batch_code: string
  part: { part_number: string; name: string; category: string }
  supplier: { code: string; name: string }
  vehicles_fitted: number; vehicles_failed: number; failure_rate: number; other_batches_failure_rate: number | null
  relative_risk: number | null; average_km_at_failure: number | null
  recovery_totals: Record<string, string>
  failures: { registration_number: string; model: string; serial_number: string; claim_number: string; claim_status: string; odometer_km: number; months_at_failure: number; failure_description: string; recovery_status: string | null; recoverable_amount: string | null }[]
  at_risk_vehicles: { registration_number: string; model: string; serial_number: string; months_in_service?: number; last_recorded_odometer_km?: number }[]
}

export interface SupplierQuality {
  period_days: number
  suppliers: { supplier_code: string; supplier_name: string; preferred_language: string; summary_en: string; summary_local: string | null
    batches: { part_name: string; batch_code: string; failures: number; average_km_at_failure: number; contract_coverage_km: number | null; early_failure_flag: boolean }[] }[]
}

export interface Roi {
  measured: Record<string, number | string | null>
  assumptions: Record<string, number | string>
  unit_economics_per_claim_inr: Record<string, string | number>
  projection_per_month: Record<string, string | number>
}

export interface EvalBlock { cases: number; claim_success_rate: number; mean_field_accuracy: number; outcome_accuracy: number; wrong_claims_filed: number; first_audio_latency_ms: { p50: number | null; p95: number | null }; cost_per_case_inr: { mean: number | null } }
export interface EvalRun { run_id: string; label: string; partial: boolean; modes: string[]; speech_source: string; noise_source: string; blocks: Record<string, EvalBlock>; by_language: Record<string, EvalBlock> }

export interface ClaimDraft {
  vehicle_identifier: string | null; part_description: string | null; odometer_km: number | null; failure_description: string | null
  cause_category: string | null; repair_action: string | null; spoken_language: string | null; extraction_confidence: number | null
  registration_number: string | null; vehicle_model: string | null; part_name: string | null; part_number: string | null
  supplier_name: string | null; batch_code: string | null; serial_number: string | null
  evidence_required?: { key: string; label: string; question: string }[]; part_evidence?: Record<string, string>; evidence_missing?: string[]
  status: 'COLLECTING' | 'AWAITING_CONFIRMATION' | 'SUBMITTED' | 'BLOCKED_DUPLICATE'
  readback_token: string | null; claim_number: string | null; corrections: { field: string; from: unknown; to: unknown }[]; missing_fields: string[]
  job_number?: string | null
  info_requests?: { claim_number: string; question: string; failure: string }[]
  info_answer?: { claim_number: string; answer: string; readback_script: string; sent: boolean; stage?: string } | null
}

export interface ShowroomVehicle {
  vin: string; registration_number: string | null; model: string; variant: string | null; colour?: string | null; build_date: string; sold: boolean
  sale_date: string | null; customer_name: string | null; customer_phone: string | null; odometer_km: number
  warranty_plan: string | null; warranty_until: string | null; warranty_km_limit: number | null; fitted_parts: number
  open_job_cards: string[]; previous_claims: { claim_number: string; status: string; repair_date: string }[]
}
export interface Ticket {
  claim_number: string; job_number: string | null; complaint: string | null; registration_number: string; model: string
  customer_name: string | null; sale_date: string | null; mechanic: string | null; part: string | null; failure: string
  cause: string | null; odometer_km: number | null; amount: number; verdict: Verdict | null; verdict_reasons: string[]
  stage: ClaimStage; info_thread: InfoMessage[]
  checks?: ClaimCheck[]; failed_checks?: string[]; warranty_contract?: WarrantyContract | null; part_evidence?: Evidence[]
}
export interface ShowroomDraft {
  kind: 'showroom'; status: 'COLLECTING' | 'AWAITING_CONFIRMATION' | 'SUBMITTED'; action: 'SALE' | 'JOB_CARD' | 'TICKET_ACTION' | null
  vehicle: ShowroomVehicle | null; sale: Record<string, any> | null; job_card: Record<string, any> | null
  ticket: Ticket | null; ticket_action: { claim_number: string; action: DealerAction; note: string | null } | null
  stock: { vin: string; model: string; variant: string; colour: string | null; build_date: string }[]
  models?: { model: string; in_stock: number; variants: string[]; colours: string[] }[]
  readback_script: string | null; result: Record<string, any> | null; history: Record<string, any>[]
}
export interface ClaimCheck { check: string; ok: boolean; detail: string }
export interface OemClaimReview {
  claim_number: string; stage: string; dealership: string | null; vehicle: string; model: string; customer_name: string | null
  mechanic: string | null; part: string | null; failure: string; odometer_km: number | null; repair_date: string
  parts_cost: number; labour_cost: number; amount: number; checks: ClaimCheck[]; failed_checks: string[]
  recommendation: 'APPROVE' | 'REJECT' | 'ASK_DEALER' | null; waiting: string[]
  part_evidence?: Evidence[]; warranty_contract?: WarrantyContract | null
}
export interface RecoveryWork {
  claim_number: string; vehicle: string | null; model: string | null; part_number: string | null; component: string | null
  trace_status: string | null; supplier: string | null; supplier_code: string | null; batch_code: string | null; serial_number: string | null
  fitted_on: string | null; batch: { vehicles_fitted: number; vehicles_failed: number; failure_rate: number; relative_risk: number | null } | null
  already_recovered: boolean; earlier_recoveries: Record<string, any>[]
  contract: Record<string, any> | null
  recommendation: { decision: DecisionKind; reason_code: string; reason_text: string; amount: number | null; supplier: string | null; explanation: string } | null
  done?: DecisionKind
}
export interface ManufacturerDraft {
  kind: 'manufacturer'; status: string; view: { tool: string; title: string; data: any } | null; history: Record<string, any>[]
  claim: OemClaimReview | null; recovery: RecoveryWork | null
  decision: { kind: 'CLAIM' | 'RECOVERY'; claim_number: string; action: string; note: string | null; amount: number | null } | null
  readback_script: string | null
}
export type AgentKind = 'showroom' | 'mechanic' | 'manufacturer'

/** A warranty recovery the manufacturer raised against the supplier (supplier portal). */
export interface SupplierClaim {
  recovery_number: string; status: 'SUBMITTED_TO_SUPPLIER' | 'RECOVERED' | 'DISPUTED'; amount: number; part_amount: number; labour_amount: number
  supplier_reference: string | null; submit_by: string; sent_at: string | null; claim_number: string; part: string; part_number: string
  batch_code: string | null; serial_number: string | null; fitted_on: string | null; repair_date: string; months_in_service: number | null
  odometer_km: number; vehicle_model: string; failure: string; cause: string; evidence: Evidence[]
  contract: { number: string; coverage: string; parts_pct: number; labour_pct: number; window_end: string | null } | null
  note: string | null; responded_by: string | null; responded_at: string | null; payment_reference: string | null
}
export interface SupplierSummary {
  supplier: { code: string; name: string }; to_pay: number; open: number; paid: number; disputed: number
  by_part: { part: string; claims: number; amount: number; batches: string[] }[]; recent: SupplierClaim[]
}
export interface AgentSession { session_id: string; mechanic_name: string; role: AgentKind; job_card: Record<string, any> | null; draft: any }

export type DecisionKind = 'RECOVER' | 'NO_RECOVERY' | 'NEEDS_INFO'
export interface RecoveryStep { stage: string; tool: string; args: Record<string, unknown>; result: Record<string, any>; summary: string; tool_ms: number }
export interface RecoveryDecision {
  id: string; claim_id: string; status: 'RUNNING' | 'DONE' | 'FAILED'; decision: DecisionKind | null; reason_code: string | null; reason_text: string | null
  part_number: string | null; supplier: string | null; amount: number | null; explanation: string | null; grounding_errors: string[]
  steps: RecoveryStep[]; planner: string; model_calls: number | null; tokens: number; cost_usd: number | null; cost_inr: number; latency_ms: number | null
  error: string | null; review_status: 'PENDING' | 'CONFIRMED' | 'OVERRIDDEN' | 'VOIDED' | null; reviewed_by: string | null; review_note: string | null
  reviewed_at: string | null; recovery_id: string | null; created_at: string | null
}
export interface QueueClaim {
  claim_id: string; source: string; vehicle_id: string; vehicle_model: string; part_number: string | null; note: string
  failure_date: string; claim_amount: number; decision: RecoveryDecision | null
}
export interface RecoveryQueue { stages: string[]; claims: QueueClaim[]; unmatched_decisions: RecoveryDecision[] }
export interface RecoveryEvalBlock {
  cases: number; passed: number; claim_success_rate: number; decision_accuracy: number; grounding_violations: number; wrong_recoveries: number
  latency_ms: { p50: number | null; p90: number | null; max: number | null }; cost_per_claim_inr: { mean: number | null }; avg_model_calls: number | null
}

// ------------------------------------------------------------------ calls
export const api = {
  login: (username: string, password: string) =>
    req<{ token: string; user: User }>('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  health: () => req<Health>('/health'),
  mechanics: () => req<Mechanic[]>('/reference/mechanics'),
  summary: () => req<Summary>('/dashboard/summary'),
  events: (limit = 60) => req<AgentEvent[]>(`/dashboard/events?limit=${limit}`),
  approvals: () => req<Approval[]>('/approvals'),
  decide: (id: string, decision: 'APPROVE' | 'REJECT', notes?: string) =>
    req(`/approvals/${id}/decision`, { method: 'POST', body: JSON.stringify({ decision, manager_name: 'Service Manager', notes }) }),
  claims: (limit = 50) => req<Claim[]>(`/claims?limit=${limit}`),
  claimsAt: (stage?: ClaimStage, limit = 200) => req<Claim[]>(`/claims?limit=${limit}${stage ? `&stage=${stage}` : ''}&source=VOICE`),
  claim: (n: string) => req<ClaimDetail>(`/claims/${n}`),
  dealerAction: (n: string, action: DealerAction, note?: string) =>
    req<ClaimDetail>(`/claims/${n}/dealer-action`, { method: 'POST', body: JSON.stringify({ action, note: note || null }) }),
  mechanicAnswer: (n: string, note: string) =>
    req<ClaimDetail>(`/claims/${n}/mechanic-answer`, { method: 'POST', body: JSON.stringify({ action: 'ANSWER', note }) }),
  manufacturerAction: (n: string, action: OemAction, note?: string, recovery_planner?: 'gemini' | 'rules') =>
    req<ClaimDetail>(`/claims/${n}/manufacturer-action`, { method: 'POST', body: JSON.stringify({ action, note: note || null, recovery_planner }) }),
  jobCards: (status?: JobCard['status']) => req<JobCard[]>(`/job-cards${status ? `?status=${status}` : ''}`),
  openJobCard: (body: { vehicle_identifier: string; complaint: string; odometer_km?: number | null; customer_phone?: string }) =>
    req<Record<string, any>>('/job-cards', { method: 'POST', body: JSON.stringify(body) }),
  vehicles: (view: 'all' | 'stock' | 'sold' = 'all', q?: string) =>
    req<VehicleRow[]>(`/showroom/vehicles?view=${view}${q ? `&q=${encodeURIComponent(q)}` : ''}`),
  sellVehicle: (vin: string, body: { customer_name: string; customer_phone?: string; registration_number?: string; sale_date?: string }) =>
    req<Record<string, any>>(`/showroom/vehicles/${vin}/sale`, { method: 'POST', body: JSON.stringify(body) }),
  editVehicle: (vin: string, body: { customer_name?: string; customer_phone?: string; registration_number?: string }) =>
    req<VehicleRow>(`/showroom/vehicles/${vin}`, { method: 'PATCH', body: JSON.stringify(body) }),
  dealerships: () => req<Dealership[]>('/dealerships'),
  supplierAccounts: () => req<SupplierAccount[]>('/suppliers/accounts'),
  roleDashboard: () => req<RoleDashboard>('/dashboard/role'),
  batches: () => req<BatchRow[]>('/traceability/batches'),
  batch: (code: string, part?: string) => req<BatchTrace>(`/traceability/batches/${encodeURIComponent(code)}${part ? `?part_number=${encodeURIComponent(part)}` : ''}`),
  supplierQuality: (translate = false) => req<SupplierQuality>(`/insights/supplier-quality${translate ? '?translate=true' : ''}`),
  roi: (claimsPerMonth: number) => req<Roi>(`/insights/roi?claims_per_month=${claimsPerMonth}`),
  evals: () => req<EvalRun[]>('/insights/evals'),
  // Supplier recovery agent
  recoveryQueue: () => req<RecoveryQueue>('/recovery/queue'),
  recoveryRun: (claim_id: string, planner: 'gemini' | 'rules') =>
    req<RecoveryDecision>('/recovery/run', { method: 'POST', body: JSON.stringify({ claim_id, planner }) }),
  recoveryReview: (id: string, action: 'CONFIRM' | 'OVERRIDE', note?: string) =>
    req<RecoveryDecision>(`/recovery/decisions/${id}/review`, { method: 'POST', body: JSON.stringify({ action, reviewer: auth.get()?.user.name ?? 'Warranty lead', note: note || null }) }),
  // REST agent channel (used by Demo Replay: real tools, no Gemini)
  openAgentSession: (kind: AgentKind, job_number?: string) =>
    req<AgentSession>('/agent/sessions', { method: 'POST', body: JSON.stringify({ kind, job_number }) }),
  utterance: (sid: string, text: string) => req(`/agent/sessions/${sid}/utterances`, { method: 'POST', body: JSON.stringify({ text }) }),
  tool: (sid: string, name: string, args: Record<string, unknown> = {}) =>
    req<{ tool: string; result: Record<string, any>; draft: any }>(`/agent/sessions/${sid}/tools/${name}`, { method: 'POST', body: JSON.stringify(args) }),
  /** The user pressed Submit under the analysis: the server saves exactly what was read back. */
  submit: (sid: string) => req<{ tool: string; result: Record<string, any>; draft: any }>(`/agent/sessions/${sid}/submit`, { method: 'POST' }),
  // Supplier portal
  supplierSummary: () => req<SupplierSummary>('/supplier/summary'),
  supplierClaims: () => req<SupplierClaim[]>('/supplier/recoveries'),
  supplierRespond: (n: string, action: 'ACCEPT' | 'DISPUTE', note?: string, payment_reference?: string) =>
    req<SupplierClaim>(`/supplier/recoveries/${n}/respond`, { method: 'POST', body: JSON.stringify({ action, note: note || null, payment_reference: payment_reference || null }) }),
  closeAgentSession: (sid: string) => req(`/agent/sessions/${sid}`, { method: 'DELETE' }),
}

export const STAGE_LABEL: Record<ClaimStage, string> = {
  AWAITING_DEALER: 'Showroom to decide', INFO_FROM_MECHANIC: 'Asked the mechanic', WITH_MANUFACTURER: 'With manufacturer',
  INFO_FROM_DEALER: 'Manufacturer asked showroom', REIMBURSED: 'Reimbursed', CUSTOMER_PAY: 'Customer pays', REJECTED: 'Rejected', VOIDED: 'Voided',
}
/** The mechanic's words for where a report stands (mirrors the server's mechanic view). */
export const MECHANIC_STATUS: Record<ClaimStage, string> = {
  AWAITING_DEALER: 'With the showroom', INFO_FROM_MECHANIC: 'Question for you', CUSTOMER_PAY: 'Customer pays', WITH_MANUFACTURER: 'Submitted for warranty',
  INFO_FROM_DEALER: 'Submitted for warranty', REIMBURSED: 'Warranty approved', REJECTED: 'Closed', VOIDED: 'Voided',
}
export const VERDICT_LABEL: Record<Verdict, string> = { WARRANTY: 'Free under warranty', CUSTOMER_PAY: 'Customer pays', NEED_INFO: 'Need more info' }

export const inr = (v: string | number | null | undefined, digits = 0) =>
  v == null ? '–' : '₹' + Number(v).toLocaleString('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: digits })
