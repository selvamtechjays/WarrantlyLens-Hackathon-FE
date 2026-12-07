import { useCallback, useEffect, useRef, useState } from 'react'
import { type AgentKind, api } from '../lib/api'
import type { ReplayScript } from './replayScript'
import { type ServerMessage, VoiceLink } from './engine'

export type Phase = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'ended' | 'error'
export type Mode = 'live' | 'replay'

export interface Line { id: number; role: 'mechanic' | 'agent' | 'system'; text: string; final: boolean }
export interface ToolStep { id: number; name: string; args: Record<string, unknown>; result?: Record<string, any>; startedAt: number; ms?: number }
/** What the session produced: a claim (mechanic), or a sale / job card (showroom). */
export interface FiledClaim {
  kind: 'CLAIM' | 'SALE' | 'JOB_CARD' | 'TICKET_ACTION' | 'INFO_ANSWER' | 'CLAIM_DECISION' | 'RECOVERY_DECISION'; claim_number: string; claim_status: string; claim_amount?: string
  review: boolean; voided?: boolean; detail?: string
}

let seq = 0
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Smoothed levels read every animation frame by the 3D core and the waveform. */
export interface LevelSource { mic: number; agent: number }

export function useVoiceAgent() {
  const [phase, setPhase] = useState<Phase>('idle')
  const [mode, setMode] = useState<Mode>('replay')
  const [lines, setLines] = useState<Line[]>([])
  const [tools, setTools] = useState<ToolStep[]>([])
  const [draft, setDraft] = useState<any | null>(null)
  const [latencies, setLatencies] = useState<number[]>([])
  const [filed, setFiled] = useState<FiledClaim | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [muted, setMuted] = useState(false)
  const [awaitingSubmit, setAwaitingSubmit] = useState(false)
  const submitWaiter = useRef<((pressed: boolean) => void) | null>(null)

  const link = useRef<VoiceLink | null>(null)
  const levels = useRef<LevelSource>({ mic: 0, agent: 0 })
  const synthLevel = useRef({ mic: 0, agent: 0 }) // replay: simulated levels
  const replayAbort = useRef(false)
  const lastMechanicAt = useRef<number | null>(null)
  const phaseRef = useRef<Phase>('idle')
  phaseRef.current = phase

  const reset = () => {
    setLines([]); setTools([]); setDraft(null); setLatencies([]); setFiled(null); setError(null); setAwaitingSubmit(false)
  }

  // ------------------------------------------------------------- shared reducers
  const appendText = useCallback((role: Line['role'], text: string, final: boolean) => {
    setLines((prev) => {
      const last = prev[prev.length - 1]
      if (last && last.role === role && !last.final) {
        const merged = { ...last, text: (last.text + text).replace(/\s+/g, ' '), final }
        return [...prev.slice(0, -1), merged]
      }
      return [...prev, { id: ++seq, role, text: text.trimStart(), final }]
    })
  }, [])
  const closeLines = () => setLines((prev) => prev.map((l) => (l.final ? l : { ...l, final: true })))

  const onToolResult = useCallback((name: string, result: Record<string, any>) => {
    setTools((prev) => {
      const idx = [...prev].reverse().findIndex((t) => t.name === name && !t.result)
      if (idx < 0) return prev
      const i = prev.length - 1 - idx
      const copy = [...prev]
      copy[i] = { ...copy[i], result, ms: Math.round(performance.now() - copy[i].startedAt) }
      return copy
    })
    if (name === 'submit_warranty_claim' && result?.filed) {
      setFiled({
        kind: 'CLAIM', claim_number: result.claim_number, claim_status: result.status, claim_amount: result.claim_amount,
        review: Boolean(result.held_for_manager_review),
      })
    }
    if (name === 'confirm_pending' && result?.saved && (result.kind === 'CLAIM_DECISION' || result.kind === 'RECOVERY_DECISION')) {
      setFiled({ kind: result.kind, claim_number: result.claim_number, claim_status: result.action, review: result.action !== 'APPROVE' && result.action !== 'RECOVER',
        detail: result.kind === 'RECOVERY_DECISION' && result.recovery_number ? `${result.recovery_number} · ${result.supplier}` : undefined })
    } else if (name === 'confirm_pending' && result?.saved) {
      setFiled(result.kind === 'SALE'
        ? { kind: 'SALE', claim_number: result.registration_number ?? result.customer_name, claim_status: 'SOLD', review: false, detail: `${result.model} ${result.variant ?? ''} · ${result.customer_name}` }
        : result.kind === 'TICKET_ACTION'
          ? { kind: 'TICKET_ACTION', claim_number: result.claim_number, claim_status: result.action, review: result.action === 'CUSTOMER_PAY', detail: result.stage }
          : { kind: 'JOB_CARD', claim_number: result.job_number, claim_status: 'OPEN', review: false, detail: `${result.registration_number} · ${result.complaint}` })
    }
    if (name === 'send_info_answer' && result?.sent) {
      setFiled({ kind: 'INFO_ANSWER', claim_number: result.claim_number, claim_status: result.stage, review: false })
    }
    if (name === 'void_filed_claim' && result?.voided) setFiled((f) => (f ? { ...f, voided: true } : f))
  }, [])

  // ------------------------------------------------------------- live mode
  const handle = useCallback((m: ServerMessage) => {
    switch (m.type) {
      case 'session_started': setPhase('listening'); break
      case 'transcript':
        if (m.role === 'mechanic') { lastMechanicAt.current = performance.now(); if (phaseRef.current !== 'speaking') setPhase('listening') }
        appendText(m.role, m.text, m.final)
        break
      case 'claim_draft': setDraft(m.draft); break
      case 'tool_call': setPhase('thinking'); setTools((p) => [...p, { id: ++seq, name: m.name, args: m.args, startedAt: performance.now() }]); break
      case 'tool_result': onToolResult(m.name, m.result); break
      case 'interrupted':
        // Close the cut-off agent line so the next reply starts a fresh bubble, and show where the person took over.
        setLines((prev) => prev.map((l) => (l.final || l.role !== 'agent' ? l : { ...l, text: `${l.text.trimEnd()} …`, final: true })))
        appendText('system', 'Interrupted: agent stopped and is listening', true); setPhase('listening'); break
      case 'turn_complete': closeLines(); if (m.latency_ms) setLatencies((p) => [...p, m.latency_ms!]); setPhase('listening'); break
      case 'notification': appendText('system', m.message, true); break
      case 'error': setError(m.message); appendText('system', m.message, true); break
      case 'session_ended': setPhase('ended'); break
    }
  }, [appendText, onToolResult])

  const startLive = useCallback(async (kind: AgentKind, job?: string) => {
    reset(); setMode('live'); setPhase('connecting')
    const l = new VoiceLink(handle, () => setPhase((p) => (p === 'error' ? p : 'ended')))
    link.current = l
    try { await l.connect({ kind, job }) } catch (e) { setError((e as Error).message); setPhase('error') }
  }, [handle])

  // ------------------------------------------------------------- replay mode (real backend tools, no Gemini)
  const speak = useCallback(async (role: 'mechanic' | 'agent', text: string, voice: boolean) => {
    // Type the line out while animating the matching level; optionally voice the agent with browser TTS.
    const lvl = synthLevel.current
    setPhase(role === 'mechanic' ? 'listening' : 'speaking')
    let spoken: Promise<void> = Promise.resolve()
    if (role === 'agent' && voice && 'speechSynthesis' in window) {
      spoken = new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(text)
        u.lang = 'en-IN'; u.rate = 1.05; u.pitch = 0.9
        u.onend = () => resolve(); u.onerror = () => resolve()
        speechSynthesis.speak(u)
      })
    }
    const words = text.split(' ')
    let acc = ''
    for (let i = 0; i < words.length; i++) {
      if (replayAbort.current) return
      acc += (i ? ' ' : '') + words[i]
      const partial = acc
      setLines((prev) => {
        const last = prev[prev.length - 1]
        if (last && last.role === role && !last.final) return [...prev.slice(0, -1), { ...last, text: partial }]
        return [...prev, { id: ++seq, role, text: partial, final: false }]
      })
      lvl[role === 'mechanic' ? 'mic' : 'agent'] = 0.35 + Math.random() * 0.55
      await sleep(role === 'mechanic' ? 95 : 70)
    }
    await spoken
    lvl.mic = lvl.agent = 0
    closeLines()
  }, [])

  const runTool = useCallback(async (sid: string, name: string, args: Record<string, unknown>) => {
    setPhase('thinking')
    setTools((p) => [...p, { id: ++seq, name, args, startedAt: performance.now() }])
    const r = await api.tool(sid, name, args)
    setDraft(r.draft)
    onToolResult(name, r.result)
    return r.result
  }, [onToolResult])

  const startReplay = useCallback(async (script: ReplayScript, kind: AgentKind, job?: string, voice = true) => {
    reset(); setMode('replay'); setPhase('connecting'); replayAbort.current = false
    let sid = ''
    try {
      const s = await api.openAgentSession(kind, job)
      sid = s.session_id
      setDraft(s.draft)
      setPhase('listening')
      let readbackToken = ''
      let last: Record<string, any> = {}
      for (const step of script.steps) {
        if (replayAbort.current) break
        if (step.submit) {
          // Human in the loop: nothing is saved until the person presses Submit under the analysis.
          setPhase('listening'); setAwaitingSubmit(true)
          const pressed = await new Promise<boolean>((resolve) => { submitWaiter.current = resolve })
          submitWaiter.current = null; setAwaitingSubmit(false)
          if (!pressed || replayAbort.current) break
          appendText('system', 'Submit pressed on screen', true)
          setPhase('thinking')
          const t0 = performance.now()
          const r = await api.submit(sid)
          setTools((p) => [...p, { id: ++seq, name: r.tool, args: { on_screen: true }, result: r.result, startedAt: t0, ms: Math.round(performance.now() - t0) }])
          setDraft(r.draft)
          onToolResult(r.tool, r.result)
          last = r.result
        }
        if (step.speaker) {
          await speak('mechanic', step.speaker, voice)
          await api.utterance(sid, step.speaker)
          lastMechanicAt.current = performance.now()
        }
        for (const t of step.tools ?? []) {
          if (replayAbort.current) break
          const args: Record<string, unknown> = typeof t.args === 'function' ? t.args(last) : { ...t.args }
          if (['submit_warranty_claim', 'confirm_pending', 'send_info_answer'].includes(t.name)) args.readback_token = readbackToken
          const result = await runTool(sid, t.name, args)
          last = result
          const token = result?.readback?.readback_token ?? result?.readback_token
          if (token) readbackToken = token
          await sleep(220)
        }
        if (lastMechanicAt.current) { setLatencies((p) => [...p, Math.round(performance.now() - lastMechanicAt.current!)]); lastMechanicAt.current = null }
        const say = typeof step.agent === 'function' ? step.agent(last) : step.agent
        if (say) await speak('agent', say, voice)
        await sleep(450)
      }
      setPhase('ended')
    } catch (e) {
      setError((e as Error).message); setPhase('error')
    } finally {
      if (sid) api.closeAgentSession(sid).catch(() => {})
    }

  }, [runTool, speak, appendText, onToolResult])

  // ------------------------------------------------------------- controls
  const stop = useCallback(() => {
    replayAbort.current = true
    submitWaiter.current?.(false)
    if ('speechSynthesis' in window) speechSynthesis.cancel()
    link.current?.end(); link.current = null
    synthLevel.current = { mic: 0, agent: 0 }
    setPhase((p) => (p === 'idle' ? p : 'ended'))
  }, [])

  const sendText = useCallback((text: string) => {
    if (!text.trim() || !link.current) return
    link.current.sendText(text); setPhase('thinking') // the server echoes the line into the transcript
  }, [])
  /** Submit under the analysis. Live: the server marks the read-back confirmed and tells the model; replay: resumes the script. */
  const submit = useCallback(() => {
    if (link.current) { link.current.confirm(); appendText('system', 'Submit pressed on screen', true); setPhase('thinking') }
    else submitWaiter.current?.(true)
  }, [appendText])
  const toggleMute = useCallback(() => setMuted((m) => { const n = !m; if (link.current) link.current.muted = n; return n }), [])

  // Level sampler: 60 fps, smoothed, written into a ref (no re-render).
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const src = mode === 'live' && link.current ? link.current.levels() : synthLevel.current
      const cur = levels.current
      cur.mic += (src.mic - cur.mic) * 0.25
      cur.agent += (src.agent - cur.agent) * 0.25
      if (mode === 'live' && link.current) {
        if (src.agent > 0.04 && phaseRef.current !== 'speaking') setPhase('speaking')
        else if (src.agent <= 0.02 && phaseRef.current === 'speaking' && !link.current.agentSpeaking) setPhase('listening')
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [mode])

  useEffect(() => () => stop(), [stop])

  return { phase, mode, lines, tools, draft, latencies, filed, error, muted, levels, startLive, startReplay, stop, sendText, submit, awaitingSubmit, toggleMute }
}
