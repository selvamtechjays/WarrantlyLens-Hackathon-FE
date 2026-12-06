// Audio + socket engine for the Gemini Live voice session.
// Mic -> AudioWorklet (PCM16 @16 kHz) -> WebSocket; agent PCM16 @24 kHz -> gapless scheduled playback.
// Exposes live RMS levels (mic + agent) for the visuals without React re-renders.

import { wsUrl } from '../lib/api'

export type ServerMessage =
  | { type: 'session_started'; session_id: string; mechanic: string }
  | { type: 'transcript'; role: 'mechanic' | 'agent'; text: string; final: boolean }
  | { type: 'claim_draft'; draft: any }
  | { type: 'tool_call'; name: string; args: Record<string, unknown> }
  | { type: 'tool_result'; name: string; result: Record<string, any> }
  | { type: 'interrupted' }
  | { type: 'turn_complete'; latency_ms: number | null }
  | { type: 'notification'; message: string }
  | { type: 'error'; message: string }
  | { type: 'session_ended'; session_id: string }

const WORKLET = `
class PcmCapture extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Int16Array(640); this.n = 0; }
  process(inputs) {
    const ch = inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        const s = Math.max(-1, Math.min(1, ch[i]));
        this.buf[this.n++] = s < 0 ? s * 0x8000 : s * 0x7fff;
        if (this.n === this.buf.length) { this.port.postMessage(this.buf.buffer, [this.buf.buffer]); this.buf = new Int16Array(640); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor('pcm-capture', PcmCapture);`

function rms(analyser: AnalyserNode | null, buf: Float32Array<ArrayBuffer>): number {
  if (!analyser) return 0
  analyser.getFloatTimeDomainData(buf)
  let sum = 0
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
  return Math.min(1, Math.sqrt(sum / buf.length) * 4)
}

export class VoiceLink {
  private ws: WebSocket | null = null
  private micCtx: AudioContext | null = null
  private micStream: MediaStream | null = null
  private micAnalyser: AnalyserNode | null = null
  private playCtx: AudioContext | null = null
  private playGain: GainNode | null = null
  private playAnalyser: AnalyserNode | null = null
  private playHead = 0
  private sources: AudioBufferSourceNode[] = []
  private buf = new Float32Array(1024)
  muted = false

  private onMessage: (m: ServerMessage) => void
  private onClose: () => void
  constructor(onMessage: (m: ServerMessage) => void, onClose: () => void) {
    this.onMessage = onMessage
    this.onClose = onClose
  }

  async connect(params: { kind: string; job?: string }): Promise<void> {
    // Create the playback context inside the user gesture so browsers allow audio.
    this.playCtx = new AudioContext({ sampleRate: 24000 })
    this.playGain = this.playCtx.createGain()
    this.playAnalyser = this.playCtx.createAnalyser()
    this.playAnalyser.fftSize = 1024
    this.playGain.connect(this.playAnalyser)
    this.playAnalyser.connect(this.playCtx.destination)

    const url = wsUrl('/voice/sessions', params)
    const ws = new WebSocket(url)
    ws.binaryType = 'arraybuffer'
    this.ws = ws
    ws.onmessage = (ev) => {
      if (ev.data instanceof ArrayBuffer) { this.play(ev.data); return }
      try {
        const msg = JSON.parse(ev.data) as ServerMessage
        if (msg.type === 'interrupted') this.flushPlayback()
        if (msg.type === 'session_started') this.startMic().catch((e) => this.onMessage({ type: 'error', message: `Microphone: ${e.message}` }))
        this.onMessage(msg)
      } catch { /* ignore */ }
    }
    ws.onclose = () => { this.teardownAudio(); this.onClose() }
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve()
      ws.onerror = () => reject(new Error('Could not reach the voice service'))
    })
  }

  private async startMic() {
    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    this.micCtx = new AudioContext({ sampleRate: 16000 })
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))
    await this.micCtx.audioWorklet.addModule(url)
    const src = this.micCtx.createMediaStreamSource(this.micStream)
    this.micAnalyser = this.micCtx.createAnalyser()
    this.micAnalyser.fftSize = 1024
    const node = new AudioWorkletNode(this.micCtx, 'pcm-capture')
    node.port.onmessage = (e) => {
      if (!this.muted && this.ws?.readyState === WebSocket.OPEN) this.ws.send(e.data)
    }
    src.connect(this.micAnalyser)
    src.connect(node)
    // A context created outside the click can start suspended: then nothing would reach the agent.
    await this.micCtx.resume().catch(() => {})
    await this.playCtx?.resume().catch(() => {})
  }

  private play(data: ArrayBuffer) {
    if (!this.playCtx || !this.playGain) return
    const pcm = new Int16Array(data)
    const audio = this.playCtx.createBuffer(1, pcm.length, 24000)
    const ch = audio.getChannelData(0)
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768
    const src = this.playCtx.createBufferSource()
    src.buffer = audio
    src.connect(this.playGain)
    const now = this.playCtx.currentTime
    this.playHead = Math.max(this.playHead, now + 0.03)
    src.start(this.playHead)
    this.playHead += audio.duration
    this.sources.push(src)
    src.onended = () => { this.sources = this.sources.filter((s) => s !== src) }
  }

  /** Barge-in: the mechanic spoke over the agent; drop queued agent audio immediately. */
  flushPlayback() {
    this.sources.forEach((s) => { try { s.stop() } catch { /* already stopped */ } })
    this.sources = []
    this.playHead = 0
  }

  get agentSpeaking() { return this.sources.length > 0 }

  levels() { return { mic: this.muted ? 0 : rms(this.micAnalyser, this.buf), agent: rms(this.playAnalyser, this.buf) } }

  // Typing or pressing Submit while the agent talks is a barge-in too: stop its audio before the new input goes out.
  sendText(text: string) { this.flushPlayback(); this.ws?.send(JSON.stringify({ type: 'text', text })) }
  confirm() { this.flushPlayback(); this.ws?.send(JSON.stringify({ type: 'confirm' })) }

  end() {
    try { this.ws?.send(JSON.stringify({ type: 'end' })) } catch { /* closed */ }
    setTimeout(() => this.ws?.close(), 300)
  }

  private teardownAudio() {
    this.flushPlayback()
    this.micStream?.getTracks().forEach((t) => t.stop())
    this.micCtx?.close().catch(() => {})
    this.playCtx?.close().catch(() => {})
    this.micCtx = this.playCtx = null
    this.micAnalyser = this.playAnalyser = null
  }
}
