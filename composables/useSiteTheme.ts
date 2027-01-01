import { onMounted, onUnmounted, ref } from 'vue'

export const useSiteTheme = () => {
  const isDarkMode = ref(false)
  const preference = ref<'system' | 'light' | 'dark'>('system')
  let media: MediaQueryList | null = null
  const apply = () => {
    isDarkMode.value = preference.value === 'system' ? Boolean(media?.matches) : preference.value === 'dark'
    document.documentElement.classList.toggle('dark-mode', isDarkMode.value)
    document.body.classList.toggle('dark-mode', isDarkMode.value)
    document.documentElement.style.colorScheme = isDarkMode.value ? 'dark' : 'light'
    const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (themeColor) themeColor.content = isDarkMode.value ? '#121212' : '#ffffff'
  }
  const setPreference = (value: typeof preference.value) => {
    preference.value = value
    try {
      if (value === 'system') localStorage.removeItem('theme')
      else localStorage.setItem('theme', value)
    } catch {}
    apply()
  }
  type ViewTransitionLike = { ready: Promise<void>; finished: Promise<void> }
  const toggleDarkMode = (event?: Event) => {
    const next: typeof preference.value = isDarkMode.value ? 'light' : 'dark'
    preference.value = next
    try {
      localStorage.setItem('theme', next)
    } catch {}
    // 押された切替ボタンの中心から円状に新テーマを広げる (View Transitions API)
    const doc = document as Document & { startViewTransition?: (cb: () => void) => ViewTransitionLike }
    const clicked = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null
    const rect =
      clicked?.getBoundingClientRect() ??
      [...document.querySelectorAll<HTMLElement>('.theme-toggle')]
        .filter((button) => button.checkVisibility())
        .map((button) => button.getBoundingClientRect())
        .find(
          (rect) =>
            rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < document.documentElement.clientHeight,
        )
    if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches || !rect) {
      apply()
      return
    }
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    document.documentElement.classList.add('view-transitioning')
    const transition = doc.startViewTransition(() => apply())
    void transition.ready
      .then(() => {
        const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 500, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' },
        )
      })
      .catch(() => {})
    void transition.finished.finally(() => document.documentElement.classList.remove('view-transitioning'))
  }
  const resetTheme = () => setPreference('system')
  const systemChanged = () => {
    if (preference.value === 'system') apply()
  }
  const storageChanged = (event: StorageEvent) => {
    if (event.key !== 'theme' && event.key !== null) return
    preference.value = event.newValue === 'dark' || event.newValue === 'light' ? event.newValue : 'system'
    apply()
  }
  onMounted(() => {
    media = matchMedia('(prefers-color-scheme: dark)')
    try {
      const stored = localStorage.getItem('theme')
      preference.value = stored === 'dark' || stored === 'light' ? stored : 'system'
    } catch {}
    apply()
    media.addEventListener('change', systemChanged)
    window.addEventListener('storage', storageChanged)
  })
  onUnmounted(() => {
    media?.removeEventListener('change', systemChanged)
    window.removeEventListener('storage', storageChanged)
  })
  return { isDarkMode, preference, toggleDarkMode, resetTheme }
}
