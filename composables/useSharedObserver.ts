let revealObserver: IntersectionObserver | null = null
let textObserver: IntersectionObserver | null = null
let onceRevealObserver: IntersectionObserver | null = null

export const useSharedObserver = () => {
  const initObservers = () => {
    if (!import.meta.client) return
    if (revealObserver) return

    const callback = (entries: IntersectionObserverEntry[]) => {
      entries.forEach((entry) => {
        entry.target.classList.toggle('is-visible', entry.isIntersecting)
      })
    }
    // v-reveal.once 用
    const onceCallback = (entries: IntersectionObserverEntry[], observer: IntersectionObserver) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('is-visible')
        observer.unobserve(entry.target)
      }
    }

    revealObserver = new IntersectionObserver(callback)
    textObserver = new IntersectionObserver(callback, { threshold: 0.2 })
    onceRevealObserver = new IntersectionObserver(onceCallback)
  }

  const getObservers = () => {
    if (!revealObserver) initObservers()
    return { revealObserver, textObserver, onceRevealObserver }
  }

  return {
    initObservers,
    getObservers,
  }
}
