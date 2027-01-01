<script setup lang="ts">
const text = ref('')
const position = ref({ left: '0px', top: '0px' })
const below = ref(false)
const tooltipElement = ref<HTMLElement | null>(null)
let anchor: HTMLElement | null = null
let description: string | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let scrollTimer: ReturnType<typeof setTimeout> | undefined
let anchorObserver: MutationObserver | undefined
let keyboardNavigation = false
let lastMouse: { x: number; y: number } | null = null
let lastTarget: HTMLElement | null = null
let lastHiddenAt = 0
const place = () => {
  if (!anchor) return
  const rect = anchor.getBoundingClientRect()
  const viewportWidth = document.documentElement.clientWidth
  const viewportHeight = document.documentElement.clientHeight
  const margin = 12
  const width = tooltipElement.value?.offsetWidth || 0
  const height = tooltipElement.value?.offsetHeight || 0
  below.value = rect.top - height - 7 < margin
  const x = rect.left + rect.width / 2
  const halfWidth = width / 2
  const top = below.value
    ? Math.max(margin, Math.min(viewportHeight - height - margin, rect.bottom + 7))
    : Math.max(height + margin, Math.min(viewportHeight - margin, rect.top - 7))
  position.value = {
    left: `${Math.max(halfWidth + margin, Math.min(viewportWidth - halfWidth - margin, x))}px`,
    top: `${top}px`,
  }
}
const move = (event: PointerEvent) => {
  if (event.pointerType !== 'mouse') return
  lastMouse = { x: event.clientX, y: event.clientY }
  if (!anchor) {
    const target = (event.target as HTMLElement)?.closest<HTMLElement>('[data-tooltip]')
    if (target) show(event)
    return
  }
}
const hide = (byScroll = false) => {
  clearTimeout(timer)
  // スクロールで消した場合だけ「同じ対象への即再表示」を許可する (キーボードやクリックで消した後は通常遅延)
  if (anchor && byScroll) {
    lastTarget = anchor
    lastHiddenAt = Date.now()
  }
  anchorObserver?.disconnect()
  if (anchor) {
    if (description) anchor.setAttribute('aria-describedby', description)
    else anchor.removeAttribute('aria-describedby')
  }
  anchor = null
  text.value = ''
}
const present = (target: HTMLElement, immediate = false) => {
  if (anchor === target) return
  hide()
  anchor = target
  description = target.getAttribute('aria-describedby')
  timer = setTimeout(
    () => {
      if (!target.isConnected) return hide()
      text.value = target.dataset.tooltip || ''
      place()
      nextTick(place)
      anchorObserver = new MutationObserver(() => {
        text.value = target.dataset.tooltip || ''
        nextTick(place)
      })
      anchorObserver.observe(target, { attributes: true, attributeFilter: ['data-tooltip'] })
      target.setAttribute('aria-describedby', [description, 'site-tooltip'].filter(Boolean).join(' '))
    },
    immediate || (target === lastTarget && Date.now() - lastHiddenAt < 600) ? 0 : 100,
  )
}
const show = (event: Event) => {
  if (event.type === 'focusin' && !keyboardNavigation) return
  if (event instanceof PointerEvent && event.pointerType !== 'mouse') return
  const target = (event.target as HTMLElement)?.closest<HTMLElement>('[data-tooltip]')
  if (!target) return
  present(target, event.type === 'focusin')
}
// スクロールで隠した後、カーソル下に [data-tooltip] が来ていたら再度出す (要素が滑り込んでも pointerover は発火しないため)
// ヘッダー等の滑り込みアニメ中は位置が変わるため、短い間隔で数回リトライする
let scrollChecks = 0
const checkUnderCursor = () => {
  if (!lastMouse || anchor) return
  const target = document.elementFromPoint(lastMouse.x, lastMouse.y)?.closest<HTMLElement>('[data-tooltip]')
  if (target) present(target, true)
  else if (scrollChecks < 5) {
    scrollChecks++
    scrollTimer = setTimeout(checkUnderCursor, 150)
  }
}
const onScroll = () => {
  if (anchor && lastMouse) {
    const rect = anchor.getBoundingClientRect()
    if (rect.bottom < 0 || rect.top > document.documentElement.clientHeight) return hide(true)
    const under = document.elementFromPoint(lastMouse.x, lastMouse.y)?.closest<HTMLElement>('[data-tooltip]')
    if (under === anchor) return place()
    return hide(true)
  }
  hide(true)
  clearTimeout(scrollTimer)
  scrollChecks = 0
  scrollTimer = setTimeout(checkUnderCursor, 160)
}
const leave = (event: Event) => {
  if (anchor?.contains(event.target as Node) && !anchor.contains((event as FocusEvent).relatedTarget as Node)) hide()
}
const key = (event: KeyboardEvent) => {
  keyboardNavigation = event.key === 'Tab'
  if (['Escape', 'Enter', ' '].includes(event.key)) hide()
}
const pointerDown = (event: PointerEvent) => {
  keyboardNavigation = false
  // 表示中のツールチップと同じ対象を押しただけなら消さない (文言の変化は observer が追従)
  if (anchor?.contains(event.target as Node)) return
  hide()
}
onMounted(() => {
  document.addEventListener('pointerover', show)
  document.addEventListener('focusin', show)
  document.addEventListener('pointermove', move, { passive: true })
  document.addEventListener('pointerout', leave)
  document.addEventListener('focusout', leave)
  document.addEventListener('pointerdown', pointerDown)
  document.addEventListener('keydown', key)
  window.addEventListener('scroll', onScroll, { capture: true, passive: true })
  window.addEventListener('resize', hide)
})
onUnmounted(() => {
  hide()
  clearTimeout(scrollTimer)
  document.removeEventListener('pointerover', show)
  document.removeEventListener('focusin', show)
  document.removeEventListener('pointermove', move)
  document.removeEventListener('pointerout', leave)
  document.removeEventListener('focusout', leave)
  document.removeEventListener('pointerdown', pointerDown)
  document.removeEventListener('keydown', key)
  window.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('resize', hide)
})
</script>
<template><Teleport to="body"><Transition name="tooltip"><div v-if="text" ref="tooltipElement" id="site-tooltip" role="tooltip" class="site-tooltip" :class="{ 'is-below': below }" :style="position">{{ text }}</div></Transition></Teleport></template>
