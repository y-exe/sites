<script setup lang="ts">
import { getTimeDetails } from '~/utils/time-details'
const props = defineProps<{ anchor: HTMLElement | null }>()
const emit = defineEmits<{ close: [] }>()
const root = ref<HTMLElement | null>(null)

// ネットワーク同期した時刻 (useNetworkTime) を rAF で刻む
const { offset, status, rtt, sync } = useNetworkTime()
const deviceNow = ref(Date.now())
let raf = 0
const tick = () => {
  deviceNow.value = Date.now()
  raf = requestAnimationFrame(tick)
}
const syncedNow = computed(() => deviceNow.value + offset.value)
const syncedSecond = computed(() => Math.floor(syncedNow.value / 1000))
const details = computed(() => getTimeDetails(new Date(syncedSecond.value * 1000)))

// JST の針・数字はミリ秒精度 (JST = UTC+9 を UTC として読む)
const jstWall = computed(() => new Date(syncedNow.value + 9 * 3600_000))
const jstTime = computed(() =>
  [jstWall.value.getUTCHours(), jstWall.value.getUTCMinutes(), jstWall.value.getUTCSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':'),
)
const jstMs = computed(() => String(jstWall.value.getUTCMilliseconds()).padStart(3, '0'))
const msOfDay = computed(
  () =>
    ((jstWall.value.getUTCHours() * 60 + jstWall.value.getUTCMinutes()) * 60 + jstWall.value.getUTCSeconds()) * 1000 +
    jstWall.value.getUTCMilliseconds(),
)
const hands = computed(() => ({
  hour: msOfDay.value / 120000,
  minute: msOfDay.value / 10000,
  second: (msOfDay.value / 1000) * 6,
}))

const offsetText = computed(() => {
  const seconds = offset.value / 1000
  const sign = seconds < 0 ? '-' : '+'
  return `${sign}${Math.abs(seconds).toFixed(3)}`
})
const syncLabel = computed(() => {
  if (status.value === 'syncing') return 'NTPサーバと時刻を同期中…'
  if (status.value === 'offline') return '同期に失敗したため端末の時計を表示中'
  return `NTPとの差は ${offsetText.value} 秒 (±${(Math.max(1, Math.round(rtt.value / 2)) / 1000).toFixed(3)} 秒) でした。`
})

const position = ref<Record<string, string>>({ visibility: 'hidden' })
let dismissed = false
const dismiss = (restore = false) => {
  if (dismissed) return
  dismissed = true
  if (restore) props.anchor?.focus({ preventScroll: true })
  emit('close')
}
const place = () => {
  if (dismissed || !root.value || !props.anchor) return
  const anchor = props.anchor.getBoundingClientRect(),
    width = document.documentElement.clientWidth,
    height = window.innerHeight
  if (anchor.bottom < 0 || anchor.top > height || anchor.right < 0 || anchor.left > width) {
    dismiss()
    return
  }
  const panelWidth = `${Math.max(0, Math.min(304, width - 24))}px`
  root.value.style.width = panelWidth
  const box = { width: root.value.offsetWidth, height: root.value.offsetHeight },
    below = height - anchor.bottom - 22,
    above = anchor.top - 22
  const useBelow = below >= box.height || below >= above
  const left = Math.max(12, Math.min(anchor.left + anchor.width / 2 - box.width / 2, width - box.width - 12))
  const top = Math.max(
    12,
    Math.min(useBelow ? anchor.bottom + 10 : anchor.top - box.height - 10, height - box.height - 12),
  )
  position.value = {
    width: panelWidth,
    left: `${left}px`,
    top: `${top}px`,
    transformOrigin: `${Math.max(0, Math.min(box.width, anchor.left + anchor.width / 2 - left))}px ${useBelow ? 'top' : 'bottom'}`,
  }
}
useResizeObserver(root, place)
useEventListener('resize', place)
useEventListener('scroll', place, { capture: true, passive: true })
onClickOutside(root, () => dismiss(), { ignore: [() => props.anchor] })
const leaveFocus = (event: FocusEvent) => {
  if (event.relatedTarget && !root.value?.contains(event.relatedTarget as Node) && event.relatedTarget !== props.anchor)
    dismiss()
}
useEventListener('keydown', (event: KeyboardEvent) => {
  if (!dismissed && event.key === 'Escape') {
    event.preventDefault()
    dismiss(true)
  }
})
onMounted(async () => {
  place()
  raf = requestAnimationFrame(tick)
  void sync()
  await nextTick()
  if (!dismissed) root.value?.focus({ preventScroll: true })
})
onUnmounted(() => cancelAnimationFrame(raf))
</script>
<template>
  <div ref="root" id="jst-time-details" class="time-details" :style="position" role="dialog" aria-modal="false" aria-labelledby="time-details-title" tabindex="-1" @focusout="leaveFocus">
    <button type="button" class="icon-button time-details-close" aria-label="時刻パネルを閉じる" data-tooltip="閉じる（Esc）" @click="dismiss(true)"><SiteIcon name="close" :size="18"/></button>
    <h3 id="time-details-title">日本時間 <span>JST</span></h3>
    <div class="time-details-main">
      <svg class="time-details-clock" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <defs><linearGradient id="clock-accent" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b82f6"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient></defs>
        <circle cx="32" cy="32" r="29" class="clock-face"/>
        <g v-for="tick in 12" :key="tick" :transform="`rotate(${tick * 30} 32 32)`"><path d="M32 6.5v4" class="clock-tick"/></g>
        <path d="M32 33V19" class="clock-hand clock-hour" :style="{ transform: `rotate(${hands.hour}deg)` }"/>
        <path d="M32 33V11" class="clock-hand clock-minute" :style="{ transform: `rotate(${hands.minute}deg)` }"/>
        <path d="M32 36.5V8.5" class="clock-hand clock-second" :style="{ transform: `rotate(${hands.second}deg)` }"/>
        <circle cx="32" cy="32" r="3" fill="url(#clock-accent)"/>
      </svg>
      <div><p class="time-details-date"><span class="roll-line"><Transition name="roll"><span :key="details.japanDate">{{ details.japanDate }}</span></Transition></span><span class="tw:sr-only">{{ details.japanDate }}</span></p><time class="time-details-digital" :aria-label="`日本時間 ${jstTime}.${jstMs}`"><RollingText :text="jstTime" /><span class="time-details-ms">.<RollingText :text="jstMs.slice(0, 1)" />{{ jstMs.slice(1) }}</span></time></div>
    </div>
    <div v-if="details.differenceMinutes" class="time-details-local"><p>あなたの端末 <span>{{ details.deviceZone }}</span></p><time :aria-label="`端末時刻 ${details.localTime}.${jstMs}`"><RollingText :text="details.localTime" /><span class="time-details-ms">.<RollingText :text="jstMs.slice(0, 1)" />{{ jstMs.slice(1) }}</span></time><span class="time-details-date"><span class="roll-line"><Transition name="roll"><span :key="details.localDate">{{ details.localDate }}</span></Transition></span><span class="tw:sr-only">{{ details.localDate }}</span></span></div>
    <p v-if="details.differenceMinutes" class="time-details-difference">{{ details.differenceLabel }}</p>
    <p class="time-details-sync">{{ syncLabel }}</p>
  </div>
</template>
