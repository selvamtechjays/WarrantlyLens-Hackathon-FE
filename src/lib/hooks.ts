import { useCallback, useEffect, useRef, useState } from 'react'
import { type AgentEvent, api, wsUrl } from './api'

/** Poll a loader; refresh() can be called after a mutation. */
export function useData<T>(loader: () => Promise<T>, deps: unknown[] = [], intervalMs = 0) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const refresh = useCallback(async () => {
    try { setData(await loaderRef.current()); setError(null) } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => {
    refresh()
    if (!intervalMs) return
    const t = setInterval(refresh, intervalMs)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return { data, error, refresh }
}

/** Live audit stream: backfill from REST, then append from the dashboard WebSocket (auto-reconnect). */
export function useLiveEvents(max = 80) {
  const [events, setEvents] = useState<AgentEvent[]>([])
  const [connected, setConnected] = useState(false)
  const [pulse, setPulse] = useState(0)

  useEffect(() => {
    let ws: WebSocket | null = null
    let stop = false
    let retry: ReturnType<typeof setTimeout>
    api.events(max).then((evs) => setEvents(evs)).catch(() => {})
    const connect = () => {
      ws = new WebSocket(wsUrl('/dashboard/stream'))
      ws.onopen = () => setConnected(true)
      ws.onclose = () => { setConnected(false); if (!stop) retry = setTimeout(connect, 2000) }
      ws.onmessage = (m) => {
        try {
          const msg = JSON.parse(m.data) as { type?: string; event?: AgentEvent }
          const ev = msg.event
          if (msg.type !== 'agent_event' || !ev?.event_type) return
          setEvents((prev) => [ev, ...prev.filter((p) => p.id !== ev.id)].slice(0, max))
          setPulse((p) => p + 1)
        } catch { /* ignore keepalives */ }
      }
    }
    connect()
    return () => { stop = true; clearTimeout(retry); ws?.close() }
  }, [max])

  return { events, connected, pulse }
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t) }, [ms])
  return now
}
