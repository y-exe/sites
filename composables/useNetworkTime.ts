// 端末時計と NTP 同期上流 (timeapi.io) の時刻のズレを補正する
// 取得できたサンプル: サーバ時刻 + 往復遅延の半分 ≒ レスポンス受信時の正しい時刻
type Sample = { offset: number; rtt: number }

let lastSyncAt = 0
let cached: Sample | null = null

const fetchTimeApi = async (): Promise<Sample> => {
  const t0 = Date.now()
  const res = await fetch('https://timeapi.io/api/Time/current/zone?timeZone=Asia/Tokyo', {
    cache: 'no-store',
    signal: AbortSignal.timeout(4000),
  })
  if (!res.ok) throw new Error(String(res.status))
  const data = (await res.json()) as { dateTime?: string }
  const t1 = Date.now()
  const serverMs = new Date(`${data.dateTime}+09:00`).getTime()
  if (!Number.isFinite(serverMs)) throw new Error('invalid payload')
  return { offset: serverMs + (t1 - t0) / 2 - t1, rtt: t1 - t0 }
}

const fetchCloudflareTrace = async (): Promise<Sample> => {
  const t0 = Date.now()
  const res = await fetch('https://cloudflare.com/cdn-cgi/trace', {
    cache: 'no-store',
    signal: AbortSignal.timeout(4000),
  })
  if (!res.ok) throw new Error(String(res.status))
  const text = await res.text()
  const t1 = Date.now()
  const seconds = Number(text.match(/^ts=(\d+(?:\.\d+)?)$/m)?.[1])
  if (!Number.isFinite(seconds)) throw new Error('invalid payload')
  return { offset: seconds * 1000 + (t1 - t0) / 2 - t1, rtt: t1 - t0 }
}

export const useNetworkTime = () => {
  // offset: 正しい時刻 = 端末時刻 + offset
  const offset = useState('net-time-offset', () => 0)
  const status = useState<'syncing' | 'synced' | 'offline'>('net-time-status', () => 'syncing')
  const rtt = useState('net-time-rtt', () => 0)

  const sync = async (force = false) => {
    if (!force && status.value === 'synced' && Date.now() - lastSyncAt < 60_000) return
    if (!force && status.value === 'offline' && Date.now() - lastSyncAt < 30_000) return
    status.value = 'syncing'
    const best = (samples: Array<PromiseSettledResult<Sample>>) =>
      samples
        .flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
        .sort((a, b) => a.rtt - b.rtt)[0] ?? null
    const sample =
      best(await Promise.allSettled([fetchTimeApi(), fetchTimeApi()])) ??
      best(await Promise.allSettled([fetchCloudflareTrace(), fetchCloudflareTrace()]))
    lastSyncAt = Date.now()
    if (sample) {
      cached = sample
      offset.value = sample.offset
      rtt.value = sample.rtt
      status.value = 'synced'
    } else {
      offset.value = cached?.offset ?? 0
      status.value = cached ? 'synced' : 'offline'
    }
  }

  return { offset, status, rtt, sync }
}
