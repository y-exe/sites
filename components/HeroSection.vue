<script setup lang="ts">
const { copy } = useSiteToast()
const { label: moodLabel } = usePlayState()
import { useIntro } from '~/composables/useIntro'
import { useVideoPlayback } from '~/composables/useVideoPlayback'
import { selectListeningActivity, type ListeningActivity, type SpotifySnapshot } from '~/utils/listening-activity'
import { discordUserId } from '~/utils/site-links'

const props = defineProps<{
  onScrollTo: (e: Event, id: string) => void
}>()

const emit = defineEmits(['open-pgp'])
const { setIntroRef } = useIntro()

const discordProfileUrl = '/discord'

const discordStatus = ref('unknown')
const discordStatusLabels: Record<string, string> = {
  online: 'オンライン',
  idle: '退席中',
  dnd: '取り込み中',
  offline: 'オフライン',
  unknown: '状況を確認中',
}
const discordStatusLabel = computed(
  () => `Discord：${discordStatusLabels[discordStatus.value] || discordStatusLabels.unknown}`,
)
const customStatus = ref({ emoji: '', emojiUrl: '', text: '', visible: false })
const avatarUrl = ref('/icon.webp')
const discordName = ref("(*'▽')")
const discordUsername = ref('@y_xyz')
const isHistoryOpen = ref(false)
const historyPopover = ref<HTMLElement | null>(null)
const historyTrigger = ref<HTMLButtonElement | null>(null)
const historyMenu = ref<HTMLElement | null>(null)
const historyMenuStyle = ref<Record<string, string>>({})
const discordVideo = ref<HTMLVideoElement | null>(null)
const nameplateVideo = ref<HTMLVideoElement | null>(null)
const reducedMotion = usePreferredReducedMotion()
const discordContact = ref<HTMLElement | null>(null)
const discordVisible = useElementVisibility(discordContact)
const documentVisibility = useDocumentVisibility()
const discordMediaPlaying = computed(
  () => discordVisible.value && documentVisibility.value === 'visible' && reducedMotion.value !== 'reduce',
)
const discordMediaRestart = computed(() => !discordVisible.value)
const syncDiscordVideos = useVideoPlayback([discordVideo, nameplateVideo], discordMediaPlaying, discordMediaRestart)
const setDiscordContact = (el: unknown) => {
  setIntroRef(el)
  discordContact.value = el instanceof HTMLElement ? el : null
}
const avatarDecorationUrl = ref('')
const nameplateBaseUrl = ref('')
const discordNameplateStyle = computed(() =>
  nameplateBaseUrl.value ? { backgroundImage: `url("${nameplateBaseUrl.value}static.png")` } : {},
)
const pastMessages = [
  { date: '2026.09', text: '自分で書いてなさ過ぎてバイブコーダー', slop: true },
  { date: '2026.06', text: '適当にコードいじいじします。詳しいことわかんない。' },
  { date: '2025.12', text: '現在活動停止中かもしれない。' },
  { date: '2025.07', text: 'なんかやってます 詳しいことは全然わかりませーん' },
  { date: '2025.05', text: 'こっち見んな童貞' },
]

const isWithinHistory = (target: Node | null) =>
  Boolean(target && (historyPopover.value?.contains(target) || historyMenu.value?.contains(target)))
const closeHistoryOnOutsideClick = (event: MouseEvent) => {
  if (!isWithinHistory(event.target as Node)) isHistoryOpen.value = false
}

const closeHistoryOnFocusOut = (event: FocusEvent) => {
  if (!isWithinHistory(event.relatedTarget as Node)) isHistoryOpen.value = false
}

const closeHistoryOnEscape = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && isHistoryOpen.value) {
    if (historyMenu.value?.contains(document.activeElement)) historyTrigger.value?.focus({ preventScroll: true })
    isHistoryOpen.value = false
  }
}

const updateHistoryMenuPosition = () => {
  if (!isHistoryOpen.value || !historyTrigger.value || !historyMenu.value) return

  const triggerRect = historyTrigger.value.getBoundingClientRect()
  if (triggerRect.bottom < 0 || triggerRect.top > window.innerHeight) {
    isHistoryOpen.value = false
    return
  }
  const gutter = 12
  const viewportWidth = document.documentElement.clientWidth
  const menuWidth = Math.min(viewportWidth - gutter * 2, 464)
  const preferredLeft = triggerRect.left + triggerRect.width / 2 - menuWidth / 2
  const left = Math.min(Math.max(gutter, preferredLeft), viewportWidth - menuWidth - gutter)
  const below = Math.max(0, window.innerHeight - triggerRect.bottom - gutter - 10)
  const above = Math.max(0, triggerRect.top - gutter - 10)
  const desiredHeight = Math.min(
    historyMenu.value.scrollHeight + historyMenu.value.offsetHeight - historyMenu.value.clientHeight,
    320,
  )
  const useBelow = below >= desiredHeight || below >= above
  const height = Math.min(desiredHeight, useBelow ? below : above)

  historyMenuStyle.value = {
    left: `${left}px`,
    top: `${useBelow ? triggerRect.bottom + 10 : triggerRect.top - height - 10}px`,
    width: `${menuWidth}px`,
    maxHeight: `${height}px`,
    transformOrigin: `${Math.max(0, Math.min(menuWidth, triggerRect.left + triggerRect.width / 2 - left))}px ${useBelow ? 'top' : 'bottom'}`,
    '--history-direction': useBelow ? '-1' : '1',
  }
}

watch(isHistoryOpen, async (open) => {
  if (open) {
    await nextTick()
    updateHistoryMenuPosition()
  }
})
useResizeObserver(historyMenu, updateHistoryMenuPosition)
useEventListener('resize', updateHistoryMenuPosition)
useEventListener('scroll', updateHistoryMenuPosition, { capture: true, passive: true })

const focusHistory = async () => {
  isHistoryOpen.value = true
  await nextTick()
  updateHistoryMenuPosition()
  historyMenu.value?.focus({ preventScroll: true })
}

const getTextDisplayLength = (text: string) => {
  let len = 0
  for (let i = 0; i < text.length; i++) {
    len += text.charCodeAt(i) > 255 ? 2 : 1
  }
  return len
}

const combinedActivityText = computed(() => {
  let text = ''
  if (currentActivity.value?.details) text += currentActivity.value.details
  if (currentActivity.value?.details && currentActivity.value?.state) text += ' - '
  if (currentActivity.value?.state) text += currentActivity.value.state
  return text
})

const needsMarquee = computed(() => {
  const txt = combinedActivityText.value
  let len = getTextDisplayLength(txt)
  if (!currentActivity.value?.timestamps?.end && elapsedFormatted.value) {
    if (txt) len += 3
    len += elapsedFormatted.value.length + 2
  }
  return len > 28
})

const customStatusNeedsMarquee = computed(() => getTextDisplayLength(customStatus.value.text) > 28)

const customStatusMarqueeStyle = computed(() => {
  const len = getTextDisplayLength(customStatus.value.text)
  const duration = Math.min(36, Math.max(12, len * 0.45))
  return { '--marquee-duration': `${duration}s` }
})

const formatTime = (ms: number) => {
  if (ms < 0) ms = 0
  const total = Math.floor(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

const elapsedFormatted = computed(() => {
  if (!currentActivity.value?.timestamps?.start) return ''
  const elapsed = Math.max(0, nowMs.value - currentActivity.value.timestamps.start)
  return formatTime(elapsed)
})

const totalFormatted = computed(() => {
  if (!currentActivity.value?.timestamps?.start || !currentActivity.value?.timestamps?.end) return ''
  const total = currentActivity.value.timestamps.end - currentActivity.value.timestamps.start
  return formatTime(total)
})

const playbackProgressPercent = computed(() => {
  if (!currentActivity.value?.timestamps?.start || !currentActivity.value?.timestamps?.end) return 0
  const start = currentActivity.value.timestamps.start
  const end = currentActivity.value.timestamps.end
  const total = end - start
  if (total <= 0) return 0
  const elapsed = Math.max(0, nowMs.value - start)
  return Math.min(100, Math.max(0, (elapsed / total) * 100))
})

const primaryGuild = ref<{ tag: string; badgeUrl: string } | null>(null)
const discordActivity = ref<ListeningActivity | null>(null)
const spotifySnapshot = ref<SpotifySnapshot | null>(null)
const spotifyCheckedAt = ref(0)
const currentActivity = computed(() =>
  selectListeningActivity(
    discordActivity.value,
    nowMs.value - spotifyCheckedAt.value < 30_000 ? spotifySnapshot.value : null,
    nowMs.value,
  ),
)

let disposed = false
let reconnect: ReturnType<typeof setTimeout> | undefined
let ws: WebSocket | null = null
let heartbeatInterval: ReturnType<typeof setInterval> | null = null
const nowMs = ref(Date.now())
let timeInterval: ReturnType<typeof setInterval> | null = null
let spotifyTimer: ReturnType<typeof setTimeout> | undefined
let spotifyRequest: AbortController | null = null

const pollSpotify = async () => {
  if (disposed || spotifyRequest) return
  clearTimeout(spotifyTimer)
  if (documentVisibility.value !== 'visible') return
  const controller = new AbortController()
  spotifyRequest = controller
  const timeout = setTimeout(() => controller.abort(), 10_000)
  try {
    const response = await fetch('/api/spotify', { signal: controller.signal, cache: 'no-store' })
    if (!response.ok) throw new Error('Spotify unavailable')
    const snapshot = await response.json()
    if (typeof snapshot.available !== 'boolean') throw new Error('Invalid Spotify response')
    if (!disposed) {
      spotifySnapshot.value = snapshot
      spotifyCheckedAt.value = Date.now()
    }
  } catch {
    if (!disposed) spotifySnapshot.value = null
  } finally {
    clearTimeout(timeout)
    spotifyRequest = null
    if (!disposed && documentVisibility.value === 'visible') spotifyTimer = setTimeout(pollSpotify, 15_000)
  }
}

watch(documentVisibility, (visibility) => {
  if (visibility === 'visible') void pollSpotify()
  else clearTimeout(spotifyTimer)
})

const connectLanyard = () => {
  if (disposed) return
  ws = new WebSocket('wss://api.lanyard.rest/socket')

  ws.onmessage = (event) => {
    const { op, d, t } = JSON.parse(event.data)

    if (op === 1) {
      heartbeatInterval = setInterval(() => {
        if (ws?.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ op: 3 }))
        }
      }, d.heartbeat_interval)

      ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: discordUserId } }))
    }

    if (op === 0 && (t === 'INIT_STATE' || t === 'PRESENCE_UPDATE')) {
      updateDiscordData(d)
    }
  }

  ws.onclose = () => {
    discordStatus.value = 'unknown'
    discordActivity.value = null
    if (heartbeatInterval) clearInterval(heartbeatInterval)
    if (!disposed) reconnect = setTimeout(connectLanyard, 5000)
  }
}

type LanyardActivity = {
  type: number
  name: string
  state?: string
  details?: string
  application_id?: string
  assets?: { large_image?: string }
  timestamps?: { start?: number; end?: number }
  emoji?: { id?: string; name?: string; animated?: boolean }
}
type LanyardData = {
  discord_status?: string
  discord_user?: {
    id: string
    username?: string
    global_name?: string | null
    display_name?: string | null
    avatar?: string | null
    avatar_decoration_data?: { asset?: string } | null
    collectibles?: { nameplate?: { asset?: string } | null } | null
    primary_guild?: { tag?: string; badge?: string; identity_guild_id?: string } | null
  }
  activities?: LanyardActivity[]
  spotify?: { song: string; artist: string; album_art_url: string; timestamps?: { start?: number; end?: number } }
}
const updateDiscordData = (data: LanyardData) => {
  if (data.discord_status && discordStatusLabels[data.discord_status]) discordStatus.value = data.discord_status

  if (data.discord_user) {
    const user = data.discord_user
    discordName.value = user.display_name || user.global_name || user.username || "(*'▽')"
    discordUsername.value = `@${user.username || 'y_xyz'}`
    if (user.avatar) {
      const ext = user.avatar.startsWith('a_') ? 'gif' : 'webp'
      avatarUrl.value = `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}?size=128`
    }
    avatarDecorationUrl.value = user.avatar_decoration_data?.asset
      ? `https://cdn.discordapp.com/avatar-decoration-presets/${user.avatar_decoration_data.asset}.png?size=160&passthrough=true`
      : ''
    nameplateBaseUrl.value = user.collectibles?.nameplate?.asset
      ? `https://cdn.discordapp.com/assets/collectibles/${user.collectibles.nameplate.asset}`
      : ''
  }

  if (data.discord_user?.primary_guild) {
    const guild = data.discord_user?.primary_guild
    primaryGuild.value = {
      tag: guild.tag,
      badgeUrl: guild.badge
        ? `https://cdn.discordapp.com/clan-badges/${guild.identity_guild_id}/${guild.badge}.png`
        : '',
    }
  } else {
    primaryGuild.value = null
  }

  const customAct = (data.activities || []).find((a) => a.type === 4)
  if (customAct && (customAct.state || customAct.emoji)) {
    const id = customAct.emoji?.id
    const emojiUrl =
      typeof id === 'string' && /^\d{17,20}$/.test(id)
        ? `https://cdn.discordapp.com/emojis/${id}.${customAct.emoji?.animated ? 'gif' : 'png'}`
        : ''
    const emoji = typeof customAct.emoji?.name === 'string' ? customAct.emoji.name : ''
    customStatus.value = { emoji, emojiUrl, text: customAct.state || '', visible: true }
  } else {
    customStatus.value = { emoji: '', emojiUrl: '', text: '', visible: false }
  }

  const otherAct = (data.activities || []).find((a) => a.type !== 4)
  if (otherAct) {
    let iconUrl = ''
    if (otherAct.assets?.large_image) {
      const largeImg = otherAct.assets.large_image
      if (largeImg.startsWith('mp:external/')) {
        iconUrl = `https://media.discordapp.net/external/${largeImg.replace('mp:external/', '')}`
      } else if (otherAct.name === 'Spotify') {
        iconUrl = `https://i.scdn.co/image/${largeImg.replace('spotify:', '')}`
      } else {
        iconUrl = `https://cdn.discordapp.com/app-assets/${otherAct.application_id}/${largeImg}.png`
      }
    }
    discordActivity.value = {
      name: otherAct.name,
      details: otherAct.details || '',
      state: otherAct.state || '',
      iconUrl,
      timestamps: otherAct.timestamps,
    }

    if (!iconUrl && otherAct.application_id) {
      fetch(`https://discord.com/api/v10/applications/${otherAct.application_id}/rpc`)
        .then((res) => res.json())
        .then((appData) => {
          if (appData.icon && discordActivity.value && discordActivity.value.name === otherAct.name) {
            discordActivity.value.iconUrl = `https://cdn.discordapp.com/app-icons/${otherAct.application_id}/${appData.icon}.webp`
          }
        })
        .catch((err) => console.error('Failed to fetch app icon:', err))
    }
  } else if (data.spotify) {
    discordActivity.value = {
      name: 'Spotify',
      details: data.spotify.song,
      state: data.spotify.artist,
      iconUrl: data.spotify.album_art_url,
      timestamps: data.spotify.timestamps,
    }
  } else {
    discordActivity.value = null
  }
}

const copyEmail = () => {
  void copy('y.exe.1201@proton.me', 'メールアドレスをコピーしました')
}

onMounted(() => {
  connectLanyard()
  void pollSpotify()
  timeInterval = setInterval(() => {
    nowMs.value = Date.now()
  }, 1000)
  document.addEventListener('click', closeHistoryOnOutsideClick)
  document.addEventListener('keydown', closeHistoryOnEscape)
})

onUnmounted(() => {
  disposed = true
  clearTimeout(reconnect)
  clearTimeout(spotifyTimer)
  spotifyRequest?.abort()
  if (ws) ws.close()
  if (heartbeatInterval) clearInterval(heartbeatInterval)
  if (timeInterval) clearInterval(timeInterval)
  document.removeEventListener('click', closeHistoryOnOutsideClick)
  document.removeEventListener('keydown', closeHistoryOnEscape)
})
</script>

<template>
  <section class="section main tw:relative tw:flex tw:min-h-screen tw:w-full tw:-translate-y-12 tw:flex-col tw:items-center tw:justify-center tw:px-8 tw:py-24 tw:max-md:px-4 tw:max-md:py-20" id="top" tabindex="-1" aria-label="Home">
    <header class="hero-text tw:relative tw:z-20 tw:mb-[0.6rem]">
      <p class="text-line-1 intro-sequence tw:mb-[0.2rem] tw:text-[clamp(2.5rem,8vw,3rem)] tw:font-black! tw:[font-family:var(--font-display)]" :ref="setIntroRef" v-split-text>
        <ElasticFace />
      </p>
      
      <h1 class="text-line-2 intro-sequence tw:mt-0 tw:mb-[0.5rem] tw:text-[clamp(1.8rem,6vw,2.2rem)] tw:font-medium tw:text-[var(--text-muted-color)] tw:[font-family:var(--font-sans)]" aria-label="y_exe — ポートフォリオ" :ref="setIntroRef" v-split-text>
        <span v-for="(char, i) in `I'm `.split('')" :key="`im-${i}`" class="char" :style="`--char-delay: ${i*50}ms`">{{ char === ' ' ? '\u00a0' : char }}</span>
        <span class="char" :style="`--char-delay: ${4*50}ms`">
          <span class="mood-label" aria-live="polite"><Transition name="mood-change"><span :key="moodLabel" :class="{ 'mood-label-long': moodLabel.length > 10 }" class="gradient-text tw:inline-block tw:bg-clip-text tw:text-transparent tw:font-bold! tw:[background-image:var(--gradient)]" >{{ moodLabel }}</span></Transition></span>
        </span>
      </h1>
      
      <p class="text-line-3 intro-sequence tw:m-0 tw:text-[clamp(0.9rem,2.5vw,1rem)] tw:text-[var(--text-muted-color)] tw:[font-family:var(--font-sans)]" :ref="setIntroRef" v-split-text>
        <span v-for="(char, i) in `わわわっわたしのオナニーを見てください！(バイブコーディング)`.split('')" :key="i" class="char" :style="`--char-delay: ${i*50}ms`">{{ char }}</span>
        <span ref="historyPopover" class="history-popover" @focusout="closeHistoryOnFocusOut">
          <button ref="historyTrigger" type="button" class="history-trigger" data-tooltip="過去のひとこと" aria-label="過去のひとことを表示" aria-controls="message-history" :aria-expanded="isHistoryOpen" @click.stop="isHistoryOpen = !isHistoryOpen" @keydown.down.prevent="focusHistory"><SiteIcon name="chevron" :size="16"/></button>
          <Teleport to="body">
          <Transition name="history-pop">
            <div v-if="isHistoryOpen" id="message-history" ref="historyMenu" class="history-menu" :style="historyMenuStyle" role="region" aria-label="過去のひとこと" tabindex="-1" data-lenis-prevent @focusout="closeHistoryOnFocusOut">
              <span class="history-menu-label">過去のひとこと</span>
              <ul class="history-list">
                <li v-for="(entry, index) in pastMessages" :key="`${entry.date}-${entry.text}`" :style="{ '--history-entry-delay': `${50 + index * 45}ms` }">
                  <time :datetime="entry.date.replace('.', '-')">{{ entry.date }}</time><span v-if="entry.slop">{{ entry.text.split('バイブ')[0] }}<a class="slop-word" href="/slop" aria-label="バイブ (Slopstrap版へ)">バイブ</a>{{ entry.text.split('バイブ')[1] }}</span><span v-else>{{ entry.text }}</span>
                </li>
              </ul>
            </div>
          </Transition>
          </Teleport>
        </span>
      </p>
    </header>

    <div class="quick-nav-buttons intro-sequence tw:mt-3 tw:flex tw:gap-[0.8rem]" :ref="setIntroRef" v-reveal data-reveal="up">
      <a href="/project" class="quick-nav-btn btn-primary tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-full tw:bg-[var(--btn-primary-bg)] tw:px-[1.5em] tw:py-[0.7em] tw:font-bold tw:text-[var(--btn-primary-text)] tw:no-underline tw:transition-[transform,box-shadow] tw:duration-200 tw:hover:scale-105 tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]" @click="onScrollTo($event, '#projects')">Projects <SiteIcon name="arrow" :size="19"/></a>
      <a href="/about" class="quick-nav-btn btn-secondary tw:inline-flex tw:items-center tw:gap-[0.5em] tw:rounded-full tw:border-2 tw:border-[var(--card-border-color)] tw:bg-[var(--card-bg-color)] tw:px-[1.5em] tw:py-[0.7em] tw:font-bold tw:text-[var(--active-text)] tw:no-underline tw:transition-[transform,box-shadow] tw:duration-200 tw:hover:scale-105 tw:hover:shadow-[0_6px_15px_var(--shadow-hover-color)]" @click="onScrollTo($event, '#about')">About <SiteIcon name="arrow" :size="19"/></a>
    </div>
    
    <div class="contact-section">
      <div class="contact-links">
        <a :href="discordProfileUrl" target="_blank" rel="noopener noreferrer" class="contact-item discord intro-sequence" :style="discordNameplateStyle" :data-has-nameplate="nameplateBaseUrl ? '' : undefined" :data-media-paused="!discordMediaPlaying ? '' : undefined" :ref="setDiscordContact" v-reveal data-reveal="up">
          <video v-if="nameplateBaseUrl" ref="nameplateVideo" class="discord-nameplate-video" :src="`${nameplateBaseUrl}asset.webm`" loop muted playsinline aria-hidden="true" @canplay="syncDiscordVideos"></video>
          <div class="discord-banner"><video ref="discordVideo" loop muted playsinline webkit-playsinline preload="auto" @canplay="syncDiscordVideos"><source src="/Discord.mp4" type="video/mp4" /><source src="/Discord.webm" type="video/webm" /></video></div>
          <div class="discord-pfp">
            <div class="discord-pfp-wrapper" :class="{ 'has-decoration': avatarDecorationUrl }">
              <img :key="avatarUrl" :src="avatarUrl" width="65" height="65" class="discord-avatar-img" alt="" />
              <img v-if="avatarDecorationUrl" :src="avatarDecorationUrl" class="discord-avatar-decoration" alt="" />
              <span class="status-indicator" :class="discordStatus" role="img" :aria-label="discordStatusLabel" :data-tooltip="discordStatusLabel"></span>
            </div>
          </div>
          <div class="discord-text">
            <div v-if="currentActivity" class="discord-activity-bubble" :class="{ 'spotify-bubble': currentActivity.name === 'Spotify' }">
              <img v-if="currentActivity.iconUrl" :src="currentActivity.iconUrl" class="activity-icon" />
              <div class="activity-text-info">
                <div class="activity-name">
                  <i v-if="currentActivity.name === 'Spotify'" class="fa-brands fa-spotify" style="color: #1ed760; margin-right: 4px;"></i>
                  {{ currentActivity.name }}
                </div>
                <div class="activity-details-combined" v-if="combinedActivityText || (!currentActivity.timestamps?.end && elapsedFormatted)">
                  <div class="marquee-wrapper" :class="{ 'is-marquee': needsMarquee }">
                    <span class="marquee-part">
                      {{ combinedActivityText }}<template v-if="!currentActivity.timestamps?.end && elapsedFormatted"><span v-if="combinedActivityText"> - </span><span class="elapsed-green"><i class="fa-solid fa-gamepad"></i> {{ elapsedFormatted }}</span></template>
                    </span>
                    <span class="marquee-part" v-if="needsMarquee">
                      {{ combinedActivityText }}<template v-if="!currentActivity.timestamps?.end && elapsedFormatted"><span v-if="combinedActivityText"> - </span><span class="elapsed-green"><i class="fa-solid fa-gamepad"></i> {{ elapsedFormatted }}</span></template>
                    </span>
                  </div>
                </div>
                <div class="activity-progress" v-if="currentActivity.timestamps?.end">
                  <span class="progress-time left">{{ elapsedFormatted }}</span>
                  <div class="progress-bar">
                    <div class="progress-fill" :class="{ 'spotify': currentActivity.name === 'Spotify' }" :style="{ width: playbackProgressPercent + '%' }"></div>
                  </div>
                  <span class="progress-time right">{{ totalFormatted }}</span>
                </div>
              </div>
            </div>
            <div v-else-if="customStatus.visible" class="discord-activity-bubble custom-status-activity-bubble">
              <span v-if="customStatus.emojiUrl || customStatus.emoji" class="activity-icon custom-status-activity-icon">
                <img v-if="customStatus.emojiUrl" :src="customStatus.emojiUrl" :alt="customStatus.emoji" class="custom-status-emoji">
                <span v-else>{{ customStatus.emoji }}</span>
              </span>
              <div class="activity-text-info">
                <div class="activity-name">
                  <i class="fa-solid fa-comment" style="color: #b5bac1; margin-right: 4px;"></i>
                  Message
                </div>
                <div v-if="customStatus.text" class="activity-details-combined">
                  <div class="marquee-wrapper" :class="{ 'is-marquee': customStatusNeedsMarquee }" :style="customStatusMarqueeStyle">
                    <span class="marquee-part">{{ customStatus.text }}</span>
                    <span class="marquee-part" v-if="customStatusNeedsMarquee">{{ customStatus.text }}</span>
                  </div>
                </div>
              </div>
            </div>
            <div class="discord-name-wrapper">
              <span class="discord-display-name">{{ discordName }}</span>
              <span class="discord-username">{{ discordUsername }}</span>
              <span v-if="primaryGuild" class="discord-guild-pill">
                <img v-if="primaryGuild.badgeUrl" :src="primaryGuild.badgeUrl" class="guild-badge" />
                <span class="guild-tag">{{ primaryGuild.tag }}</span>
              </span>
            </div>
          </div>
          <i class="fa-brands fa-discord discord-icon"></i>
        </a>
        
        <a href="/x" target="_blank" rel="noopener noreferrer" class="contact-item intro-sequence" :ref="setIntroRef" v-reveal data-reveal="up">
          <div class="contact-info-left"><i class="fa-brands fa-twitter"></i><span class="contact-name">Twitter</span></div>
          <span class="contact-username-pill">@y__exe</span>
        </a>
        <a href="/github" target="_blank" rel="noopener noreferrer" class="contact-item intro-sequence" :ref="setIntroRef" v-reveal data-reveal="up">
          <div class="contact-info-left"><i class="fa-brands fa-github"></i><span class="contact-name">GitHub</span></div>
          <span class="contact-username-pill">@y-exe</span>
        </a>
        <button type="button" disabled class="contact-item intro-sequence" data-original-look :ref="setIntroRef" v-reveal data-reveal="up">
          <div class="contact-info-left"><i class="fa-brands fa-telegram"></i><span class="contact-name">Telegram</span></div>
          <span class="contact-username-pill">@y_exe</span>
        </button>
        <a href="/signal" target="_blank" rel="noopener noreferrer" class="contact-item intro-sequence" :ref="setIntroRef" v-reveal data-reveal="up">
          <div class="contact-info-left"><i class="fa-brands fa-signal-messenger"></i><span class="contact-name">Signal</span></div>
          <span class="contact-username-pill">@yexe.77</span>
        </a>
        <button type="button" class="contact-item intro-sequence" data-original-look :ref="setIntroRef" v-reveal data-reveal="up" aria-label="メールアドレスをコピー" @click="copyEmail">
          <div class="contact-info-left"><i class="fa-solid fa-envelope"></i><span class="contact-name">Email</span></div>
          <span class="contact-username-pill">y.exe.1201</span>
        </button>
        <button type="button" class="contact-item intro-sequence" data-original-look :ref="setIntroRef" v-reveal data-reveal="up" aria-haspopup="dialog" @click="emit('open-pgp')">
          <div class="contact-info-left"><i class="fa-solid fa-ellipsis"></i><span class="contact-name">その他</span></div>
          <span class="contact-username-pill">Links</span>
        </button>
        
        <div class="server-status intro-sequence" :ref="setIntroRef" v-reveal data-reveal="up">
          <a class="icon-button server-status-link" href="/status" target="_blank" rel="noopener noreferrer" aria-label="ステータスページを新しいタブで開く" data-tooltip="ステータスページを開く"><SiteIcon name="external" :size="18"/></a>
          <h3 aria-label="起動状況" class="hover-highlight" v-split-text>
            <span v-for="(char, i) in `起動状況`.split('')" :key="i" aria-hidden="true" class="char" :style="`--char-delay: ${i*50}ms`">{{ char }}</span>
          </h3>
          <div class="shields-group">
            <img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fhealthchecks.io%2Fb%2F3%2F1752f580-da82-41d6-9c7f-c5b1bef99679.shields" alt="Server1" width="100" height="20" loading="eager">
            <img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fhealthchecks.io%2Fb%2F3%2F4d231738-cb09-47c8-8c85-a3d763b750d0.shields" alt="Server2" width="100" height="20" loading="eager">
          </div>
        </div>
      </div>
    </div>
    
    <a href="/project" id="scroll-down-container" class="intro-sequence tw:absolute tw:bottom-12 tw:flex tw:flex-col tw:items-center tw:text-[var(--text-muted-color)] tw:no-underline tw:animate-[bounce_2s_infinite] tw:hover:text-[var(--active-text)]" :ref="setIntroRef" aria-label="Scroll to Projects" v-reveal data-reveal="up" @click="onScrollTo($event, '#projects')">
      <span class="scroll-down-text tw:mb-[0.5em] tw:text-[0.9em] tw:font-bold tw:[font-family:var(--font-display)]">Projects</span>
      <SiteIcon name="chevron" :size="24" class="scroll-down-icon"/>
    </a>
  </section>
</template>

<style scoped>
.discord-avatar-img {
  border-radius: 50%;
  object-fit: cover;
  width: 100%;
  height: 100%;
}

.discord-name-wrapper {
  display: flex;
  align-items: center;
  gap: 8px;
}

.discord-avatar-decoration {
  position: absolute;
  inset: -12%;
  width: 124%;
  height: 124%;
  object-fit: contain;
  pointer-events: none;
}

.discord-nameplate-video {
  position: absolute;
  inset: 0;
  z-index: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: right center;
  pointer-events: none;
}

.contact-item.discord[data-has-nameplate] {
  background-repeat: no-repeat;
  background-position: right center;
  background-size: auto 100%;
}

.contact-item.discord[data-has-nameplate]::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background: linear-gradient(90deg, rgba(20, 18, 18, 0.22), rgba(20, 18, 18, 0.04));
}

.contact-item.discord[data-has-nameplate] > :not(.discord-nameplate-video) {
  z-index: 2;
}

.discord-guild-pill {
  display: flex;
  align-items: center;
  gap: 4px;
  background-color: #111214;
  border-radius: 6px;
  padding: 3px 6px;
  font-size: 0.72rem;
  font-weight: 700;
  color: #DBDEE1;
  line-height: 1;
}

.guild-badge {
  width: 14px;
  height: 14px;
  border-radius: 2px;
  object-fit: cover;
}

.discord-activity-bubble {
  background: #111214;
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 6px;
  padding: 4px 6px;
  margin-bottom: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  width: max-content;
  max-width: 260px;
  position: relative;
}

.discord-activity-bubble::before {
  content: '';
  position: absolute;
  top: 60%;
  right: 100%;
  border-width: 10px 14px 0 0;
  border-style: solid;
  border-color: transparent #111214 transparent transparent;
}

.discord-activity-bubble:not(.spotify-bubble) {
  padding: 6px 10px;
  border-radius: 8px;
}

.discord-activity-bubble:not(.spotify-bubble) .activity-icon {
  width: 36px;
  height: 36px;
}

.discord-activity-bubble:not(.spotify-bubble) .activity-name {
  font-size: 0.85rem;
}

.discord-activity-bubble:not(.spotify-bubble) .activity-details-combined {
  font-size: 0.75rem;
}

.activity-icon {
  width: 28px;
  height: 28px;
  border-radius: 4px;
  object-fit: cover;
}

.custom-status-activity-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #232428;
  color: #f2f3f5;
  font-size: 1.25rem;
  flex-shrink: 0;
}

.custom-status-activity-icon :deep(.custom-status-emoji) {
  width: 22px;
  height: 22px;
}

.activity-text-info {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  line-height: 1.1;
  min-width: 140px;
}

.activity-text-info > div {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.activity-name {
  font-weight: bold;
  color: #f2f3f5;
  font-size: 0.75rem;
  margin-bottom: 1px;
}

.activity-details-combined {
  color: #b5bac1;
  font-size: 0.65rem;
  overflow: hidden;
  white-space: nowrap;
  width: 100%;
}

.elapsed-green {
  color: #23a559;
}

.marquee-wrapper {
  display: inline-block;
  white-space: nowrap;
}

.marquee-wrapper.is-marquee {
  animation: marquee-scroll var(--marquee-duration, 10s) linear infinite;
}

.marquee-part {
  display: inline-block;
}

.marquee-wrapper.is-marquee .marquee-part {
  padding-right: 30px;
}

@keyframes marquee-scroll {
  0% { transform: translateX(0); }
  100% { transform: translateX(-50%); }
}

.activity-progress {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  margin-top: 4px;
}

.progress-time {
  font-size: 0.6rem;
  color: #b5bac1;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.progress-time.left { text-align: right; }
.progress-time.right { text-align: left; }

.progress-bar {
  flex-grow: 1;
  height: 4px;
  background-color: #4f545c;
  border-radius: 2px;
  overflow: hidden;
  position: relative;
  min-width: 60px;
}

.progress-fill {
  height: 100%;
  background-color: #e9ecef;
  border-radius: 2px;
}

.progress-fill.spotify {
  background-color: #1db954;
}

.activity-time-inline {
  margin-left: 4px;
  color: #82858f;
  font-variant-numeric: tabular-nums;
}

/* バイブ → 虹色リンク、押すと /slop へ */
.slop-word {
  display: inline-block;
  background: linear-gradient(90deg, #ff3ec8, #ffd447, #3cff9e, #38c3ff, #b96bff, #ff3ec8);
  background-size: 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  text-decoration: none;
  animation: slop-gradient 1.6s linear infinite;
  filter: drop-shadow(0 0 6px rgba(255, 62, 200, 0.8));
}
@keyframes slop-gradient { to { background-position: 300% 0; } }
@media (prefers-reduced-motion: reduce) { .slop-word { animation: none; filter: none; } }
</style>
