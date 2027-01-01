<script setup lang="ts">
import { getReadmeShields, type ProjectShield } from '~/utils/project-shields'
import { getProjectTags, getProjectTagCounts } from '~/utils/project-tags'
import { useGallerySwipe } from '~/composables/useGallerySwipe'
import { computed, inject, onMounted, onUnmounted, watch } from 'vue'
import type { Project } from '~/utils/projects'

type RepoMeta = {
  pushed_at?: string
  updated_at?: string
  default_branch?: string
  stargazers_count?: number
  forks_count?: number
  language?: string | null
  license?: { spdx_id?: string | null; name?: string } | null
}
type ProjectDetails = {
  shields: ProjectShield[]
  commitTrend: string
  content: string
  contentLoaded: boolean
  repo: RepoMeta | null
}
const props = defineProps<{ projects: Project[] | null; status: string; requestedProject?: string | null }>()
const emit = defineEmits<{ retry: []; 'close-link': []; 'open-link': [name: string] }>()
const { copy } = useSiteToast()
const projectLinkCopied = ref(false)
let projectLinkTimer: ReturnType<typeof setTimeout> | undefined
let linkedProjectName: string | null = null
const selectedTag = ref('all')
const projectGrid = ref<HTMLElement | null>(null)
const projectGridHeight = ref<string>()
const isFiltering = ref(false)
let filterMotionTimer: ReturnType<typeof setTimeout> | undefined
watch(
  selectedTag,
  () => {
    isFiltering.value = true
    clearTimeout(filterMotionTimer)
    filterMotionTimer = setTimeout(() => {
      isFiltering.value = false
    }, 750)
  },
  { flush: 'sync' },
)
useResizeObserver(projectGrid, (entries) => {
  const height = entries[0]?.borderBoxSize[0]?.blockSize
  if (height !== undefined) projectGridHeight.value = `${height}px`
})
const lockProjectResult = (element: Element) => {
  const el = element as HTMLElement
  const rect = el.getBoundingClientRect()
  const parent = el.parentElement?.getBoundingClientRect()
  if (!parent) return
  Object.assign(el.style, {
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    left: `${rect.left - parent.left}px`,
    top: `${rect.top - parent.top}px`,
  })
  el.inert = true
}
const releaseProjectResult = (element: Element) => {
  const el = element as HTMLElement
  Object.assign(el.style, { width: '', height: '', left: '', top: '' })
  el.inert = false
}
const projectTagFilters = computed(() => getProjectTagCounts(props.projects || []))
const filteredProjects = computed(() => {
  return (props.projects || []).filter(
    (project) => selectedTag.value === 'all' || getProjectTags(project).includes(selectedTag.value),
  )
})
watch(projectTagFilters, (tags) => {
  if (selectedTag.value !== 'all' && !tags.some((tag) => tag.name === selectedTag.value)) selectedTag.value = 'all'
})
const resetProjectFilters = () => {
  selectedTag.value = 'all'
}

const themeTriggerRef = ref<HTMLElement | null>(null)
const registerThemeTrigger = inject<(el: HTMLElement) => void>('registerThemeTrigger')
const projectDetails = ref<Record<number, ProjectDetails>>({})
const contentRequested = new Set<number>()
const selectedProject = ref<Project | null>(null)
const projectReturnFocus = ref<HTMLElement | null>(null)
useDialogFocus(
  computed(() => Boolean(selectedProject.value)),
  '.project-modal-overlay',
  () => closeProject(),
  () => projectReturnFocus.value,
)
const currentProjectImageIndex = ref(0)
const imageDirection = ref(1)
const isImageViewerOpen = ref(false)
const galleryExpand = ref<HTMLButtonElement | null>(null)
const galleryThumbnails = ref<HTMLElement | null>(null)
const galleryImageBusy = ref(true)
const carouselPlaying = ref(true)
const reducedMotion = usePreferredReducedMotion()
const revealSelectedThumbnail = () => {
  const strip = galleryThumbnails.value
  const active = strip?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (!strip || !active) return
  const left = active.offsetLeft - 4
  const right = active.offsetLeft + active.offsetWidth + 4
  const target =
    left < strip.scrollLeft
      ? left
      : right > strip.scrollLeft + strip.clientWidth
        ? right - strip.clientWidth
        : strip.scrollLeft
  strip.scrollTo({
    left: Math.max(0, Math.min(target, strip.scrollWidth - strip.clientWidth)),
    behavior: reducedMotion.value === 'reduce' ? 'auto' : 'smooth',
  })
}
watch(currentProjectImageIndex, revealSelectedThumbnail, { flush: 'post' })
useResizeObserver(galleryThumbnails, revealSelectedThumbnail)
watch(reducedMotion, (value) => {
  if (value === 'reduce') {
    carouselPlaying.value = false
    stopProjectCarousel()
  }
})
const carouselHovered = ref(false)
const carouselFocused = ref(false)
const carouselInteracting = computed(
  () => carouselHovered.value || carouselFocused.value || gallerySwipe.dragging.value,
)
const carouselCycle = ref(0)
const projectHeroParallax = ref({ x: 0, y: 0 })
let projectCarouselTimer: ReturnType<typeof setInterval> | undefined

const githubRequest = async (resource: string, repo?: string) => {
  const query = new URLSearchParams({ resource })
  if (repo) query.set('repo', repo)
  const response = await fetch(`/api/github?${query}`)
  if (!response.ok) throw new Error('GitHub request failed')
  return response.json()
}

const relativeUpdate = (date: string) => {
  const timestamp = new Date(date).getTime()
  if (!Number.isFinite(timestamp)) return ''
  const elapsed = Math.max(0, Date.now() - timestamp)
  const minutes = Math.floor(elapsed / 60_000)
  if (minutes < 1) return 'たった今'
  if (minutes < 60) return `${minutes}分前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}時間前`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}日前`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months}か月前`
  return `${Math.floor(months / 12)}年前`
}

const updateDetails = (project: Project, patch: Partial<ProjectDetails>) => {
  const current = projectDetails.value[project.id] || {
    shields: [],
    commitTrend: '',
    content: '',
    contentLoaded: project.readmeSource !== 'github' || !project.repo,
    repo: null,
  }
  projectDetails.value[project.id] = { ...current, ...patch }
}

const openProject = (project: Project, fromLink = false) => {
  projectReturnFocus.value = fromLink
    ? document.getElementById('projects')
    : (document.activeElement as HTMLElement | null)
  if (!fromLink) {
    linkedProjectName = project.slug
    emit('open-link', project.slug)
  }
  selectedProject.value = project
}

const closeProject = () => {
  selectedProject.value = null
  linkedProjectName = null
  if (props.requestedProject) emit('close-link')
}

const copyProjectLink = async () => {
  if (!selectedProject.value) return
  const url = new URL(`/project/${encodeURIComponent(selectedProject.value.slug)}`, window.location.origin)
  projectLinkCopied.value = await copy(url.href, 'プロジェクトのURLをコピーしました')
  clearTimeout(projectLinkTimer)
  projectLinkTimer = setTimeout(() => {
    projectLinkCopied.value = false
  }, 2200)
}

const projectHeroParallaxStyle = computed(() => ({
  transform: `translate3d(${projectHeroParallax.value.x}px, ${projectHeroParallax.value.y}px, 0)`,
}))

let projectParallaxFrame = 0
let projectParallaxPoint = { x: 0, y: 0 }
const updateProjectHeroParallax = (event: PointerEvent) => {
  if (event.pointerType !== 'mouse' || !selectedProject.value) return
  projectParallaxPoint = { x: event.clientX, y: event.clientY }
  if (projectParallaxFrame) return
  projectParallaxFrame = requestAnimationFrame(() => {
    projectParallaxFrame = 0
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !selectedProject.value) return
    const x = projectParallaxPoint.x / window.innerWidth - 0.5
    const y = projectParallaxPoint.y / window.innerHeight - 0.5
    projectHeroParallax.value = { x: x * 10, y: y * 8 }
  })
}

const resetProjectHeroParallax = () => {
  if (projectParallaxFrame) cancelAnimationFrame(projectParallaxFrame)
  projectParallaxFrame = 0
  projectHeroParallax.value = { x: 0, y: 0 }
}

const projectImages = (project: Project) => {
  if (project.galleryMode === 'custom' || !project.repo) return project.images || []
  const meta = projectDetails.value[project.id]?.repo
  const version = encodeURIComponent(
    meta?.pushed_at || meta?.updated_at || project.updatedLabel || project.updatedAt || '1',
  )
  return [`https://opengraph.githubassets.com/${version}/y-exe/${encodeURIComponent(project.repo)}`]
}

const projectThumbnail = (project: Project) => projectImages(project)[0] || '/notfrond.png'
const projectUpdatedAt = (project: Project) => {
  const meta = projectDetails.value[project.id]?.repo
  return meta?.pushed_at || meta?.updated_at || project.updatedLabel || project.updatedAt || ''
}

const decodeReadme = (content: string) => {
  const bytes = Uint8Array.from(atob(content.replace(/\s/g, '')), (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

const selectedDetails = computed(() =>
  selectedProject.value ? projectDetails.value[selectedProject.value.id] : undefined,
)
const selectedProjectImages = computed(() => (selectedProject.value ? projectImages(selectedProject.value) : []))
const currentProjectImage = computed(
  () => selectedProjectImages.value[currentProjectImageIndex.value] || '/notfrond.png',
)
const expandedImage = computed(() => (isImageViewerOpen.value ? currentProjectImage.value : null))
// GitHub OGP 画像は 2:1、アップロード・同梱画像は 16:9
const galleryAspect = computed(() => (currentProjectImage.value.includes('opengraph.githubassets.com') ? 2 : 16 / 9))

const selectedContent = computed(() => {
  const project = selectedProject.value
  if (!project) return ''
  if (project.readmeSource === 'manual') return project.body
  if (project.readmeSource === 'none') return ''
  const details = projectDetails.value[project.id]
  if (details?.contentLoaded) return details.content || project.body || project.intro || ''
  return ''
})
const descriptionLoading = computed(() => {
  const project = selectedProject.value
  if (project?.readmeSource !== 'github' || !project.repo) return false
  return !projectDetails.value[project.id]?.contentLoaded
})
const selectedIntro = computed(() => {
  const project = selectedProject.value
  if (!project?.intro || project.intro === selectedContent.value) return ''
  return project.intro
})
const projectHomepage = computed(() => {
  const raw = selectedProject.value?.homepage
  if (!raw) return ''
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
    return ['https:', 'http:'].includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
})
const repoUrl = computed(() =>
  selectedProject.value?.repo ? `https://github.com/y-exe/${encodeURIComponent(selectedProject.value.repo)}` : '',
)
const selectedLanguage = computed(() => {
  const project = selectedProject.value
  if (!project) return ''
  return project.language || projectDetails.value[project.id]?.repo?.language || ''
})
const selectedLicense = computed(() => {
  const project = selectedProject.value
  if (!project) return ''
  const meta = projectDetails.value[project.id]?.repo
  return project.license || meta?.license?.spdx_id || meta?.license?.name || ''
})

const changeProjectImage = (direction: number, restartTimer = true) => {
  const images = selectedProjectImages.value
  if (document.hidden && !restartTimer) return
  if (images.length < 2) return
  galleryImageBusy.value = true
  imageDirection.value = direction < 0 ? -1 : 1
  currentProjectImageIndex.value = (currentProjectImageIndex.value + direction + images.length) % images.length
  if (restartTimer) startProjectCarousel()
}

const gallerySwipe = useGallerySwipe(
  () => selectedProjectImages.value.length > 1,
  (direction) => changeProjectImage(direction),
)
const { style: gallerySwipeStyle, dragging: galleryDragging } = gallerySwipe
watch(galleryDragging, () => startProjectCarousel())

const openViewerFromImage = (event: MouseEvent) => {
  if (galleryImageBusy.value || expandedImage.value) return
  const target = event.target as Element
  if (!target.closest('.gallery-image-content') || target.closest('button, a')) return
  isImageViewerOpen.value = true
}
const selectProjectImage = (index: number) => {
  if (currentProjectImageIndex.value === index) return
  galleryImageBusy.value = true
  imageDirection.value = index < currentProjectImageIndex.value ? -1 : 1
  currentProjectImageIndex.value = index
  startProjectCarousel()
}

const startProjectCarousel = () => {
  stopProjectCarousel()
  if (
    expandedImage.value ||
    galleryImageBusy.value ||
    !carouselPlaying.value ||
    carouselInteracting.value ||
    selectedProjectImages.value.length < 2 ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return
  carouselCycle.value++
  projectCarouselTimer = setInterval(() => changeProjectImage(1, false), 4_000)
}

const stopProjectCarousel = () => {
  if (projectCarouselTimer) clearInterval(projectCarouselTimer)
  projectCarouselTimer = undefined
}

const toggleCarousel = () => {
  carouselPlaying.value = !carouselPlaying.value
  startProjectCarousel()
}
const interactWithCarousel = (value: boolean) => {
  carouselHovered.value = value
  startProjectCarousel()
}

const focusCarousel = (event: FocusEvent) => {
  const gallery = event.currentTarget as HTMLElement
  carouselFocused.value = event.type === 'focusin' || gallery.contains(event.relatedTarget as Node)
  startProjectCarousel()
}
const galleryKeyboard = (event: KeyboardEvent) => {
  if (event.altKey || event.ctrlKey || event.metaKey || selectedProjectImages.value.length < 2) return
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') changeProjectImage(event.key === 'ArrowLeft' ? -1 : 1)
  else selectProjectImage(event.key === 'Home' ? 0 : selectedProjectImages.value.length - 1)
}
watch(expandedImage, startProjectCarousel)
watch(galleryImageBusy, startProjectCarousel)
watch(selectedProject, () => {
  isImageViewerOpen.value = false
})

const getCommitTrend = async (repo: string, retry = 0): Promise<string> => {
  try {
    const response = await fetch(`/api/github?${new URLSearchParams({ resource: 'commit-activity', repo })}`)
    if (response.status === 202 && retry < 2) {
      await new Promise((resolve) => setTimeout(resolve, 1_000))
      return getCommitTrend(repo, retry + 1)
    }
    if (!response.ok) return ''
    const activity = await response.json()
    if (!Array.isArray(activity) || !activity.length) return ''
    const weeklyCounts = activity.map((week: { total?: number }) => week.total || 0)
    const maxCount = Math.max(1, ...weeklyCounts)
    return weeklyCounts
      .map((count, index) => {
        const x = (index / (weeklyCounts.length - 1)) * 100
        const y = 22 - (count / maxCount) * 19
        return `${x.toFixed(2)},${y.toFixed(2)}`
      })
      .join(' ')
  } catch {
    return ''
  }
}

const loadProjectMeta = async (project: Project) => {
  updateDetails(project, {})
  if (!project.repo) return
  const repo = project.repo
  void getCommitTrend(repo).then((commitTrend) => {
    if (commitTrend) updateDetails(project, { commitTrend })
  })
  try {
    const meta = (await githubRequest('repo', repo)) as RepoMeta
    if (meta && typeof meta === 'object') updateDetails(project, { repo: meta })
  } catch {
    // 非公開・削除済みリポジトリでも保存済みの情報で表示を続ける
  }
}

const loadProjectContent = async (project: Project) => {
  const repo = project.repo
  if (!repo) {
    if (project.readmeSource === 'github') updateDetails(project, { content: '', contentLoaded: true })
    return
  }
  try {
    const readme = await githubRequest('readme', repo)
    const source = typeof readme?.content === 'string' ? decodeReadme(readme.content) : ''
    const branch = projectDetails.value[project.id]?.repo?.default_branch || 'main'
    const shields = source
      ? getReadmeShields(source, { owner: { login: 'y-exe' }, name: repo, default_branch: branch })
      : []
    updateDetails(project, {
      shields,
      ...(project.readmeSource === 'github' ? { content: source, contentLoaded: true } : { contentLoaded: true }),
    })
  } catch {
    updateDetails(project, { contentLoaded: true })
  }
}

const ensureProjectContent = (project: Project) => {
  if (project.readmeSource === 'none') return
  if (contentRequested.has(project.id)) return
  contentRequested.add(project.id)
  void loadProjectContent(project)
}

onMounted(() => {
  if (themeTriggerRef.value && registerThemeTrigger) {
    registerThemeTrigger(themeTriggerRef.value)
  }
  watch(
    () => props.projects,
    (projects) => {
      if (projects) projects.forEach(loadProjectMeta)
    },
    { immediate: true },
  )
  watch(
    [() => props.requestedProject, () => props.projects],
    ([slug, projects]) => {
      if (!slug) {
        if (linkedProjectName && selectedProject.value?.slug === linkedProjectName) selectedProject.value = null
        linkedProjectName = null
        return
      }
      const project = projects?.find((item) => item.slug === slug)
      if (!project || (linkedProjectName === slug && selectedProject.value?.id === project.id)) return
      linkedProjectName = slug
      openProject(project, true)
    },
    { immediate: true },
  )
})

watch(selectedProject, (project) => {
  clearTimeout(projectLinkTimer)
  projectLinkCopied.value = false
  if (import.meta.client) document.body.classList.toggle('project-modal-open', Boolean(project))
  if (project) {
    galleryImageBusy.value = true
    currentProjectImageIndex.value = 0
    carouselPlaying.value = !matchMedia('(prefers-reduced-motion: reduce)').matches
    carouselHovered.value = false
    carouselFocused.value = false
    resetProjectHeroParallax()
    ensureProjectContent(project)
    startProjectCarousel()
    window.addEventListener('pointermove', updateProjectHeroParallax, { passive: true })
  } else {
    resetProjectHeroParallax()
    stopProjectCarousel()
    window.removeEventListener('pointermove', updateProjectHeroParallax)
  }
})

onUnmounted(() => {
  clearTimeout(projectLinkTimer)
  clearTimeout(filterMotionTimer)
  window.removeEventListener('pointermove', updateProjectHeroParallax)
  stopProjectCarousel()
  if (import.meta.client) document.body.classList.remove('project-modal-open')
})
</script>

<template>
  <section id="projects" tabindex="-1" aria-label="Projects" class="section projects-section tw:relative tw:flex tw:min-h-screen tw:w-full tw:max-w-[1200px] tw:flex-col tw:items-center tw:justify-center tw:bg-transparent tw:px-8 tw:py-24 tw:max-md:px-4 tw:max-md:py-20">
    <div ref="themeTriggerRef" style="position: absolute; top: 0; height: 1px; width: 100%; pointer-events: none;"></div>

    <h2 aria-label="Projects" class="section-title hover-highlight" v-split-text>
      <span v-for="(char, i) in `Projects`.split('')" :key="i" aria-hidden="true" class="char" :style="`--char-delay: ${i*50}ms`">{{ char }}</span>
    </h2>
    <div v-if="projects?.length" class="project-toolbar" v-reveal>
      <ProjectTagFilter :active="selectedTag" :tags="projectTagFilters" :total="projects.length" @select="selectedTag = $event" />
    </div>
    <div v-if="status === 'error'" class="project-request-error" role="status"><SiteIcon name="alert" :size="20"/><p>{{ projects?.length ? '一覧を更新できませんでした。前回取得した内容を表示しています。' : 'プロジェクトを読み込めませんでした。' }}</p><button type="button" class="filter-reset" @click="emit('retry')"><SiteIcon name="replay" :size="16"/>再読み込み</button></div>
    <div v-if="status !== 'error' || projects?.length" class="project-results-stage" :class="{ 'is-filtering': isFiltering }" :style="{ height: projectGridHeight }">
    <div ref="projectGrid">
    <div v-if="(status === 'pending' || status === 'idle') && (!projects || projects.length === 0)" class="projects-grid tw:grid tw:w-full tw:gap-6"><p class="project-loading-label" role="status">プロジェクトを読み込んでいます...</p><div v-for="placeholder in 6" :key="`loading-${placeholder}`" class="project-skeleton" aria-hidden="true"><span></span><span></span></div></div>
    <p v-else-if="!projects || projects.length === 0">公開されているプロジェクトはありません。</p>
    <TransitionGroup v-else name="project-filter" tag="div" class="projects-grid tw:grid tw:w-full tw:gap-6" @before-leave="lockProjectResult" @after-leave="releaseProjectResult" @leave-cancelled="releaseProjectResult">
      <div v-if="!filteredProjects.length" key="no-results" class="project-empty"><SiteIcon name="search" :size="26"/><p>一致するプロジェクトがありません。</p><button type="button" class="filter-reset" @click="resetProjectFilters">絞り込みを解除</button></div>
      <div v-for="(project, index) in filteredProjects" :key="project.id" class="project-card-slot" :style="{ '--project-filter-delay': `${Math.min(index, 5) * 45}ms` }">
      <button type="button" class="project-card tw:flex tw:flex-col tw:text-left tw:no-underline tw:bg-[var(--card-bg-color)] tw:border tw:border-[var(--card-border-color)] tw:text-inherit tw:shadow-[0_4px_15px_var(--shadow-color)] tw:hover:shadow-[0_12px_25px_var(--shadow-hover-color)]" :style="{ '--project-reveal-delay': `${Math.min(index, 5) * 65}ms` }" :aria-label="`${project.title} の詳細を開く`" v-reveal @click="openProject(project)">
        <div class="project-image">
          <div class="project-image-media" :style="{ backgroundImage: `url(${projectThumbnail(project)})` }"></div>
          <div class="project-image-overlay"></div>
          <svg v-if="projectDetails[project.id]?.commitTrend" class="project-commit-trend" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><polyline :points="projectDetails[project.id].commitTrend" /></svg>
          <div class="project-heading">
            <h3 class="tw:[font-family:var(--font-display)]">{{ project.title }}</h3>
            <p v-if="projectUpdatedAt(project)" class="project-updated">
              <span><SiteIcon name="clock" :size="13"/> 最終更新 {{ relativeUpdate(projectUpdatedAt(project)) }}</span>
            </p>
          </div>
          <div class="project-view-label"><i class="fa-solid fa-eye" aria-hidden="true"></i> 見る</div>
        </div>
      </button>
      </div>
    </TransitionGroup>
    </div>
    </div>
    <Teleport to="body">
      <Transition name="project-modal-pop" :duration="{ enter: 700, leave: 180 }">
        <div v-if="selectedProject" class="project-modal-overlay tw:fixed tw:inset-0 tw:z-[3000] tw:grid tw:place-items-center tw:overflow-y-auto tw:p-[clamp(1rem,4vw,3.5rem)] tw:bg-[rgba(9,12,20,0.84)]" :inert="Boolean(expandedImage)" role="dialog" aria-modal="true" :aria-label="`${selectedProject.title} の詳細`" data-lenis-prevent @click.self="closeProject">
          <button class="project-modal-close project-modal-close-in fullscreen-back-button tw:fixed tw:top-6 tw:right-6 tw:z-[3001] tw:inline-flex tw:items-center tw:justify-center tw:cursor-pointer tw:rounded-lg tw:border-2 tw:border-[var(--card-border-color-dark)] tw:bg-[var(--pill-bg-color-dark)] tw:p-0 tw:text-[var(--text-color-dark)] tw:transition-[background-color,color] tw:duration-200 tw:hover:bg-[var(--text-color-dark)] tw:hover:text-[var(--bg-color-dark)] tw:max-[760px]:top-3 tw:max-[760px]:right-3" type="button" aria-label="プロジェクト詳細を閉じる" data-tooltip="閉じる（Esc）" @click="closeProject"><SiteIcon name="close" :size="24" class="modal-desktop-close-icon"/><SiteIcon name="back" :size="24" class="modal-mobile-back-icon"/></button>
          <article :class="{ 'has-no-images': !selectedProjectImages.length }" class="project-modal project-modal-content-in tw:relative tw:w-[min(72rem,100%)] tw:max-h-[min(94vh,66rem)] tw:overflow-hidden tw:rounded-[1.25rem] tw:bg-[var(--card-bg-color)] tw:text-[var(--active-text)] tw:shadow-[0_1.5rem_5rem_rgba(0,0,0,0.42)] tw:[transform-origin:center]" data-lenis-prevent>
            <div class="project-modal-hero tw:relative tw:min-h-[clamp(8rem,20vh,12rem)] tw:overflow-hidden tw:bg-[url('/notfrond.png')] tw:bg-center tw:bg-cover">
              <div class="project-modal-parallax tw:absolute tw:-inset-4 tw:will-change-transform tw:transition-transform tw:duration-300 tw:ease-out" :style="projectHeroParallaxStyle">
                <div class="project-modal-hero-blur" :style="selectedProjectImages[0] ? { backgroundImage: `url(${selectedProjectImages[0]})` } : {}"></div>
                <div class="project-modal-hero-image project-modal-hero-image-in" :style="selectedProjectImages[0] ? { backgroundImage: `url(${selectedProjectImages[0]})` } : {}"></div>
              </div>
              <div class="project-modal-hero-overlay"></div>
              <div class="project-modal-title project-modal-title-in tw:absolute tw:right-[clamp(1.25rem,4vw,3rem)] tw:bottom-[clamp(1.25rem,4vw,2.5rem)] tw:left-[clamp(1.25rem,4vw,3rem)] tw:text-white">
                <p v-if="projectUpdatedAt(selectedProject)"><SiteIcon name="clock" :size="13"/> 最終更新 {{ relativeUpdate(projectUpdatedAt(selectedProject)) }}</p>
                <div class="project-modal-heading"><h2>{{ selectedProject.title }}</h2><button class="icon-button project-share" type="button" :aria-label="projectLinkCopied ? 'コピーしました' : 'プロジェクトのURLをコピー'" :data-tooltip="projectLinkCopied ? 'コピーしました' : 'プロジェクトのURLをコピー'" @click="copyProjectLink"><SiteIcon name="link" :checked="projectLinkCopied" :size="19"/></button></div>
                <div class="project-detail-tags" aria-label="タグ"><button v-for="tag in getProjectTags(selectedProject)" :key="tag" type="button" :aria-label="`#${tag} で絞り込む`" @click="selectedTag = tag; closeProject()">#{{ tag }}</button></div>
              </div>
            </div>
            <div :key="selectedProject.id" class="project-modal-body tw:grid tw:max-h-[min(66vh,40rem)] tw:grid-cols-[minmax(0,1fr)_minmax(12rem,16rem)] tw:overflow-hidden tw:bg-[var(--card-bg-color)]">
              <main class="project-modal-readme tw:min-h-0 tw:overflow-y-auto tw:px-[clamp(1.35rem,5vw,3rem)] tw:py-[clamp(1.35rem,4vw,2.4rem)]">
                <div v-if="selectedDetails?.shields?.length" class="project-modal-badges project-modal-description-in" aria-label="プロジェクトのバッジ">
                  <component :is="shield.href ? 'a' : 'span'" v-for="shield in selectedDetails.shields" :key="shield.src" class="tw:inline-flex tw:max-w-full" :href="shield.href ? outboundPathFor(shield.href) : undefined" :target="shield.href ? '_blank' : undefined" :rel="shield.href ? 'noopener noreferrer' : undefined" :aria-label="shield.href ? `${shield.alt}（新しいタブで開く）` : undefined">
                    <img :src="shield.src" :alt="shield.alt" />
                  </component>
                </div>
                <ProjectDescription v-if="selectedIntro" :source="selectedIntro" class="project-modal-description project-modal-description-in tw:mt-0 tw:mb-5 tw:text-[0.96rem] tw:leading-[1.7] tw:text-[var(--text-muted-color)]" />
                <ProjectDescription v-if="selectedContent" :source="selectedContent" class="project-modal-description project-modal-description-in tw:mt-0 tw:mb-5 tw:text-[0.96rem] tw:leading-[1.7] tw:text-[var(--text-muted-color)]" />
                <p v-else-if="descriptionLoading" class="project-modal-description project-modal-description-in tw:mt-0 tw:mb-5 tw:text-[0.9rem] tw:text-[var(--text-muted-color)]" role="status">READMEを読み込んでいます...</p>
                <div v-if="selectedProjectImages.length" class="gallery-interaction" @pointerenter="interactWithCarousel(true)" @pointerleave="interactWithCarousel(false)" @focusin="focusCarousel" @focusout="focusCarousel" @keydown="galleryKeyboard"><div class="project-gallery project-gallery-in tw:relative tw:grid tw:h-auto tw:max-h-[min(52vh,26rem)] tw:mx-auto tw:place-items-center tw:overflow-hidden tw:rounded-[0.8rem] tw:bg-[var(--pill-bg-color)]" :style="{ aspectRatio: galleryAspect, maxWidth: `calc(min(52vh, 26rem) * ${galleryAspect})`, '--gallery-direction': imageDirection }" aria-label="プロジェクト画像" @pointerdown="gallerySwipe.start" @pointermove="gallerySwipe.move" @pointerup="gallerySwipe.end" @pointercancel="gallerySwipe.cancel" @lostpointercapture="gallerySwipe.cancel" @click.capture="gallerySwipe.click" @click="openViewerFromImage" @dragstart.prevent>
                  <ProjectGalleryImage class="gallery-swipe-image" :class="{ 'can-swipe': selectedProjectImages.length > 1, 'is-dragging': galleryDragging }" :style="gallerySwipeStyle" :src="currentProjectImage" :alt="`${selectedProject.title} の画像 ${currentProjectImageIndex + 1}`" @busy="galleryImageBusy = $event" />
                  <button ref="galleryExpand" type="button" class="icon-button gallery-expand" :disabled="galleryImageBusy" aria-label="画像を拡大" data-tooltip="画像を拡大" @click="isImageViewerOpen = true"><SiteIcon name="expand" :size="18"/></button>
                  <button v-if="selectedProjectImages.length > 1" class="project-gallery-arrow project-gallery-arrow-prev" type="button" aria-label="前の画像" data-tooltip="前の画像" @click="changeProjectImage(-1)"><SiteIcon name="chevron" :size="20" class="chevron-prev"/></button>
                  <button v-if="selectedProjectImages.length > 1" class="project-gallery-arrow project-gallery-arrow-next" type="button" aria-label="次の画像" data-tooltip="次の画像" @click="changeProjectImage(1)"><SiteIcon name="chevron" :size="20" class="chevron-next"/></button>
                  <div v-if="selectedProjectImages.length > 1" class="gallery-controls"><span v-if="carouselPlaying" :key="`${currentProjectImageIndex}-${carouselCycle}`" class="gallery-controls-progress" :class="{ 'is-paused': carouselInteracting || galleryImageBusy }" aria-hidden="true"></span><span class="gallery-count" :aria-live="carouselPlaying && !carouselInteracting ? 'off' : 'polite'">{{ currentProjectImageIndex + 1 }} / {{ selectedProjectImages.length }}</span><button type="button" class="icon-button gallery-play" :aria-label="carouselPlaying ? '自動再生を停止' : '自動再生を開始'" :data-tooltip="carouselPlaying ? '自動再生を停止' : '自動再生を開始'" :aria-pressed="carouselPlaying" @click="toggleCarousel"><SiteIcon :name="carouselPlaying ? 'pause' : 'play'" :size="16"/></button></div>
                </div>
                <div v-if="selectedProjectImages.length > 1" ref="galleryThumbnails" class="gallery-thumbnails" role="group" aria-label="画像を選ぶ" data-no-ripple><button v-for="(image, index) in selectedProjectImages" :key="`${image}-${index}`" type="button" :aria-label="`${index + 1} 枚目を表示`" :aria-pressed="currentProjectImageIndex === index" @click="selectProjectImage(index)"><img :src="image" alt="" loading="lazy" /><span class="gallery-thumbnail-index">{{ index + 1 }}</span></button></div></div>
                <div v-else class="project-gallery-empty project-gallery-in"><SiteIcon name="image" :size="22"/><span>画像はありません</span></div>
              </main>
              <aside class="project-modal-sidebar project-modal-sidebar-in tw:min-h-0 tw:overflow-y-auto tw:bg-[color-mix(in_srgb,var(--pill-bg-color)_48%,transparent)] tw:p-[clamp(1.35rem,3vw,2rem)]" aria-label="プロジェクト情報">
                <h3 class="project-modal-sidebar-heading-in tw:mt-0 tw:mb-[0.9rem] tw:text-[1.35rem] tw:leading-normal tw:text-[var(--active-text)]">関連サイト</h3>
                <ProjectRelatedLink v-if="projectHomepage" :href="projectHomepage" :via="`/project/${encodeURIComponent(selectedProject.slug)}/website`" />
                <ProjectRelatedLink v-if="repoUrl" :href="repoUrl" />
                <ProjectRelatedLink v-for="link in selectedProject.links" :key="link" :href="link" />
                <dl class="project-facts project-modal-sidebar-in"><template v-if="selectedLanguage"><dt>主な言語</dt><dd><img v-if="languageIcons[selectedLanguage]" class="project-language-icon" :src="`/icons/languages/${languageIcons[selectedLanguage]}.svg`" alt="" />{{ selectedLanguage }}</dd></template><template v-if="selectedLicense"><dt>ライセンス</dt><dd>{{ selectedLicense }}</dd></template><template v-if="selectedProject.repo"><dt>GitHub</dt><dd><SiteIcon name="star" :size="15"/>{{ selectedDetails?.repo?.stargazers_count || 0 }}<SiteIcon name="fork" :size="15"/>{{ selectedDetails?.repo?.forks_count || 0 }}</dd></template></dl>
              </aside>
            </div>
          </article>
        </div>
      </Transition>
    </Teleport>
    <ImageViewer :src="expandedImage" :return-focus="galleryExpand" :index="currentProjectImageIndex" :count="selectedProjectImages.length" :direction="imageDirection" :alt="selectedProject ? `${selectedProject.title} の画像 ${currentProjectImageIndex + 1}` : ''" @step="changeProjectImage" @select="selectProjectImage" @close="isImageViewerOpen = false" />
  </section>
</template>
