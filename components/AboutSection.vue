<script setup lang="ts">
import { createSpring } from '~/utils/spring'
const props = defineProps<{
  setIntroRef?: (el: unknown) => void
}>()

const { copy } = useSiteToast()
const sectionLinkCopied = ref(false)
let sectionLinkTimer: ReturnType<typeof setTimeout> | undefined
const copySectionLink = async () => {
  sectionLinkCopied.value = await copy('https://yexe.net/about', 'About のURLをコピーしました')
  clearTimeout(sectionLinkTimer)
  sectionLinkTimer = setTimeout(() => {
    sectionLinkCopied.value = false
  }, 1800)
}
const now = useNow()
const clockReady = useMounted()
const timeTrigger = ref<HTMLButtonElement | null>(null),
  timeDetailsOpen = ref(false)

const currentJstTime = computed(() => {
  if (!clockReady.value) return '--:--'
  const timeString = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tokyo',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(now.value)

  return timeString
})

const avatar = ref<HTMLElement | null>(null)
const avatarArena = ref<HTMLElement | null>(null)
const instrument = useToyAudio()
const avatarSpin = useAvatarSpin(
  avatar,
  (delta, seconds) => {
    void instrument.scratch((delta / 360) * 0.86, seconds)
  },
  instrument.endScratch,
)
const avatarBall = useAvatarBall(avatar, avatarArena, ref(true), (note) => {
  void instrument.note(note, 0.2)
})
const avatarGesture = useAvatarGesture(avatar, avatarSpin, avatarBall, () => {
  void instrument.prepareScratch()
})
const greeting = ref<HTMLElement | null>(null)
const avatarVisible = useElementVisibility(avatar)
const greetingVisible = useElementVisibility(greeting)
const documentVisibility = useDocumentVisibility()
const greetingWords = [
  { text: 'Hello,', offset: 0 },
  { text: "I'm", offset: 7 },
  { text: "(*'▽')", offset: 11 },
]
const waveTimers: ReturnType<typeof setTimeout>[] = []
const letterSprings = new Map<HTMLElement, ReturnType<typeof createSpring<'lift' | 'tilt'>>>()
let avatarSpring: ReturnType<typeof createSpring<'lift' | 'tilt' | 'squash'>> | undefined
let clickDirection = 1
const springFor = (letter: HTMLElement) => {
  let spring = letterSprings.get(letter)
  if (!spring) {
    spring = createSpring(
      { lift: 0, tilt: 0 },
      ({ lift, tilt }) => {
        letter.style.transform = `translateY(${lift}px) rotate(${tilt}deg)`
      },
      { stiffness: 240, damping: 13 },
    )
    letterSprings.set(letter, spring)
  }
  return spring
}
const jiggleIcon = () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  clickDirection *= -1
  avatarSpring?.to({ lift: 0, tilt: 0, squash: 0 })
  avatarSpring?.kick({ lift: -430, tilt: 280 * clickDirection, squash: 1.6 })
  replayGreeting()
}
const replayGreeting = () => {
  waveTimers.forEach(clearTimeout)
  waveTimers.length = 0
  greeting.value?.querySelectorAll<HTMLElement>('.greeting-letter').forEach((letter, index) => {
    waveTimers.push(
      setTimeout(() => {
        springFor(letter).to({ lift: 0, tilt: 0 })
        springFor(letter).kick({ lift: -245, tilt: index % 2 ? 80 : -80 })
      }, index * 34),
    )
  })
}
watch([avatarVisible, documentVisibility], ([visible, visibility]) => {
  if (!visible || visibility !== 'visible') {
    avatarSpring?.jump({ lift: 0, tilt: 0, squash: 0 })
    clickDirection = 1
  }
})
watch([greetingVisible, documentVisibility], ([visible, visibility]) => {
  if (!visible || visibility !== 'visible') {
    waveTimers.forEach(clearTimeout)
    waveTimers.length = 0
    letterSprings.forEach((spring) => {
      spring.jump({ lift: 0, tilt: 0 })
    })
  }
})
const followAvatar = (event: PointerEvent) => {
  if (avatarGesture.move(event)) {
    avatarSpring?.to({ lift: 0, tilt: 0, squash: 0 })
    return
  }
  if (avatarSpin.dragging.value) return
  if (event.pointerType !== 'mouse' || !avatar.value || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const bounds = avatar.value.getBoundingClientRect()
  avatarSpring?.to({ tilt: (event.clientX - bounds.left - bounds.width / 2) / 6, lift: -5 })
}
watch(avatarSpin.dragging, (value) => {
  if (value) avatarSpring?.to({ lift: 0, tilt: 0, squash: 0 })
})
const clickAvatar = (event: MouseEvent) => {
  if (avatarGesture.click(event)) jiggleIcon()
}
onMounted(() => {
  avatarSpring = createSpring(
    { lift: 0, tilt: 0, squash: 0 },
    ({ lift, tilt, squash }) => {
      const image = avatar.value?.querySelector('img')
      if (image)
        image.style.transform = `translateY(${lift}px) rotate(${tilt}deg) scale(${1 + squash}, ${1 - squash * 0.65})`
    },
    { stiffness: 200, damping: 12 },
  )
})
onUnmounted(() => {
  clearTimeout(sectionLinkTimer)
  waveTimers.forEach(clearTimeout)
  avatarSpring?.stop()
  letterSprings.forEach((spring) => {
    spring.stop()
  })
})
</script>

<template>
  <section id="about" tabindex="-1" aria-label="About" class="section about-section tw:relative tw:flex tw:min-h-screen tw:w-full tw:max-w-[1200px] tw:flex-col tw:items-center tw:justify-center tw:bg-transparent tw:px-8 tw:py-24 tw:max-md:px-4 tw:max-md:py-20">
    <div class="section-heading">
      <h2 aria-label="About" class="section-title hover-highlight" v-split-text>
        <span v-for="(char, i) in `About`.split('')" :key="i" aria-hidden="true" class="char" :style="`--char-delay: ${i*50}ms`">{{ char }}</span>
      </h2>
      <button type="button" class="icon-button section-link-copy" :aria-label="sectionLinkCopied ? 'コピーしました' : 'About のURLをコピー'" :data-tooltip="sectionLinkCopied ? 'コピーしました' : 'About のURLをコピー'" @click="copySectionLink"><SiteIcon name="link" :checked="sectionLinkCopied" :size="19"/></button>
    </div>
    <p class="about-subtitle hover-highlight tw:mt-0 tw:mb-8 tw:text-base tw:text-[var(--text-muted-color)]" v-reveal>なんかいろいろ</p>
    <div class="about-container tw:grid tw:w-full tw:grid-cols-[repeat(auto-fit,minmax(320px,1fr))] tw:gap-8">
      <div ref="avatarArena" class="about-card avatar-arena tw:flex tw:flex-col tw:justify-center tw:rounded-2xl tw:border tw:border-[var(--card-border-color)] tw:bg-[var(--card-bg-color)] tw:p-8 tw:text-center tw:shadow-[0_4px_15px_var(--shadow-color)]">
        <div class="about-avatar-shell" :style="{ transform: `translate(${avatarBall.offset.x}px, ${avatarBall.offset.y}px)` }">
        <button ref="avatar" class="about-avatar-action" :class="{ 'is-spinning': avatarSpin.dragging.value || avatarBall.dragging.value }" type="button" aria-label="アイコンで遊ぶ" aria-description="縁を回すとスクラッチ、つかんで引っぱると音の玉。左右キーで回転、ShiftとEnterで投げる" @contextmenu.prevent @pointerdown="avatarGesture.start" @pointermove="followAvatar" @pointerup="avatarGesture.end" @pointercancel="avatarGesture.cancel" @lostpointercapture="avatarGesture.cancel" @keydown="avatarSpin.key($event)" @keydown.enter.shift.prevent="avatarBall.toss($event)" @dragstart.prevent @pointerleave="avatarSpring?.to({ tilt: 0, lift: 0 })" @click="clickAvatar">
        <span class="avatar-spin-layer">
        <NuxtImg 
          src="/icon.webp" 
          alt="y_exe icon" 
          id="about-icon"
          class="tw:mx-auto tw:mb-[0.6rem] tw:size-[100px] tw:rounded-full tw:border-[3px] tw:border-[var(--card-border-color)] tw:transition-transform tw:duration-300 tw:hover:scale-110"
          v-reveal 
          width="132"
          height="132"
          format="webp" 
          loading="eager"

        />
        </span>
        </button>
        </div>
        <h2 :aria-label="greetingWords.map(word => word.text).join(' ')" ref="greeting" class="about-greeting section-title hover-highlight tw:mt-0! tw:mb-[0.35rem]! tw:w-fit tw:max-w-full tw:self-center tw:text-[2em]! tw:leading-[1.05]!" v-split-text>
          <template v-for="(word, wordIndex) in greetingWords" :key="word.text"><span class="greeting-word"><span v-for="(char, i) in word.text" :key="i" aria-hidden="true" class="char" :style="`--char-delay: ${(word.offset + i) * 50}ms`"><span class="greeting-letter">{{ char }}</span></span></span><span v-if="wordIndex < greetingWords.length - 1" aria-hidden="true" class="char greeting-space" :style="`--char-delay: ${(word.offset + word.text.length) * 50}ms`"><span class="greeting-letter">&nbsp;</span></span></template>
        </h2>
        <p class="about-description hover-highlight tw:mt-0 tw:mb-[1.25em] tw:max-w-full tw:self-center tw:text-base tw:leading-[1.5] tw:text-[var(--text-muted-color)]" v-reveal>indie dev &amp; video editor</p>
        <div class="info-pills tw:flex tw:flex-wrap tw:justify-center tw:gap-[0.8em]">
          <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow,color] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:text-[var(--active-text)] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="fa-solid fa-user"></i> He/Him</span>
          <span v-reveal id="about-time" class="info-time-pill tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow,color] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:text-[var(--active-text)] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="fa-solid fa-clock" aria-hidden="true"></i> JST - {{ currentJstTime }}<button ref="timeTrigger" class="info-time-trigger" type="button" aria-label="日本時間と端末の時差を見る" aria-haspopup="dialog" aria-controls="jst-time-details" :aria-expanded="timeDetailsOpen" data-tooltip="時刻と時差を見る" @click="timeDetailsOpen = !timeDetailsOpen"></button></span>
          <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow,color] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:text-[var(--active-text)] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="fa-solid fa-location-dot"></i> FUKUOKA</span>
        </div>
      </div>
      
      <div class="about-card tw:rounded-2xl tw:border tw:border-[var(--card-border-color)] tw:bg-[var(--card-bg-color)] tw:p-8 tw:text-left tw:shadow-[0_4px_15px_var(--shadow-color)]">
        <div class="tech-category tw:mb-8 last:tw:mb-0">
          <h3 aria-label="IDEs" class="hover-highlight tw:mt-0 tw:mb-[1em] tw:text-base tw:leading-normal tw:font-medium tw:tracking-[1px] tw:text-[var(--text-muted-color)] tw:uppercase" v-split-text><span v-for="(c,i) in 'IDEs'.split('')" :key="i" aria-hidden="true" class="char" :style="`--char-delay: ${i*50}ms`">{{c}}</span></h3>
          <div class="tech-pills tw:flex tw:flex-wrap tw:gap-[0.8em]">
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-vscode-plain"></i> VSCode</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-intellij-plain"></i> IntelliJ IDEA</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-vim-plain"></i> Vim</span>
          </div>
        </div>

        <div class="tech-category tw:mb-8 last:tw:mb-0">
          <h3 aria-label="Frontend" class="hover-highlight tw:mt-0 tw:mb-[1em] tw:text-base tw:leading-normal tw:font-medium tw:tracking-[1px] tw:text-[var(--text-muted-color)] tw:uppercase" v-split-text><span v-for="(c,i) in 'Frontend'.split('')" :key="i" aria-hidden="true" class="char" :style="`--char-delay: ${i*50}ms`">{{c}}</span></h3>
          <div class="tech-pills tw:flex tw:flex-wrap tw:gap-[0.8em]">
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-typescript-plain"></i> TypeScript</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-javascript-plain"></i> JavaScript</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-vuejs-plain"></i> Vue.js</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-nuxtjs-plain"></i> Nuxt.js</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-react-original"></i> React</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-nextjs-plain"></i> Next.js</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-astro-plain"></i> Astro</span>
          </div>
        </div>

        <div class="tech-category tw:mb-8 last:tw:mb-0">
          <h3 aria-label="Backend" class="hover-highlight tw:mt-0 tw:mb-[1em] tw:text-base tw:leading-normal tw:font-medium tw:tracking-[1px] tw:text-[var(--text-muted-color)] tw:uppercase" v-split-text><span v-for="(c,i) in 'Backend'.split('')" :key="i" aria-hidden="true" class="char" :style="`--char-delay: ${i*50}ms`">{{c}}</span></h3>
          <div class="tech-pills tw:flex tw:flex-wrap tw:gap-[0.8em]">
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-nodejs-plain"></i> Node.js</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><svg viewBox="0 0 500 500" width="1em" height="1em" class="tw:shrink-0" aria-hidden="true"><path fill="currentColor" d="M 257.5,0.5 C 258.822,0.330034 259.989,0.663368 261,1.5C 298.193,46.8936 333.193,93.8936 366,142.5C 390.289,179.069 410.955,217.735 428,258.5C 455.221,331.104 441.054,394.271 385.5,448C 336.892,489.082 280.892,505.082 217.5,496C 141.727,480.551 90.2265,436.718 63,364.5C 55.9081,340.989 53.5748,316.989 56,292.5C 60.0384,250.347 70.0384,209.68 86,170.5C 92.6509,154.514 101.318,139.848 112,126.5C 120.715,136.88 129.048,147.547 137,158.5C 140.682,162.349 144.515,166.016 148.5,169.5C 178.917,109.136 215.251,52.8028 257.5,0.5 Z"/></svg> Hono</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-python-plain"></i> Python</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-go-plain"></i> Go</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-java-plain"></i> Java</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-kotlin-plain"></i> Kotlin</span>
            <span v-reveal class="tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-lg tw:bg-[var(--pill-bg-color)] tw:px-[1em] tw:py-[0.5em] tw:text-[0.9em] tw:font-medium tw:text-[var(--text-muted-color)] tw:transition-[transform,box-shadow] tw:duration-150 tw:ease-[var(--ease-out-expo)] tw:hover:scale-[1.08] tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]"><i class="devicon-postgresql-plain"></i> PostgreSQL</span>
          </div>
        </div>
      </div>
    </div>
    <SiteFooter />
    <Teleport to="body"><Transition name="time-details-pop"><TimeDetails v-if="timeDetailsOpen" :anchor="timeTrigger" @close="timeDetailsOpen = false"/></Transition></Teleport>
  </section>
</template>
