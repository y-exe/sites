import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes, createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'
import { parse, compileScript } from '@vue/compiler-sfc'
import { createRenderer, h, nextTick, ref } from 'vue'

test('carousel gives each decoded image four seconds and pauses for interaction and loading', async (t) => {
  const source = await readFile(new URL('../components/ProjectsSection.vue', import.meta.url), 'utf8')
  const script = compileScript(parse(source).descriptor, { id: 'carousel-test', genDefaultAs: 'Projects' })
  const vueUrl = pathToFileURL(createRequire(import.meta.url).resolve('vue/dist/vue.runtime.esm-bundler.js')).href
  const code = stripTypeScriptTypes(`
    import { ref, nextTick } from 'vue';
    const usePreferredReducedMotion = () => ref('no-preference');
    const useResizeObserver = () => {};
    const useEventListener = () => {};
    const useDialogFocus = () => {};
    let copiedProjectLink;
    const useSiteToast = () => ({ copy: async value => { copiedProjectLink = value; return true } });
    export const getCopiedProjectLink = () => copiedProjectLink;
    ${script.content}
    export default Projects;
  `)
    .replaceAll("from 'vue'", `from '${vueUrl}'`)
    .replace("from '~/utils/language-icons'", `from '${new URL('../utils/language-icons.ts', import.meta.url).href}'`)
    .replace(
      "from '~/composables/useGallerySwipe'",
      `from '${new URL('../composables/useGallerySwipe.ts', import.meta.url).href}'`,
    )
    .replace("from '~/utils/project-search'", `from '${new URL('../utils/project-search.ts', import.meta.url).href}'`)
    .replace("from '~/utils/project-shields'", `from '${new URL('../utils/project-shields.ts', import.meta.url).href}'`)
    .replace("from '~/utils/project-tags'", `from '${new URL('../utils/project-tags.ts', import.meta.url).href}'`)
    .replace("from '~/utils/site-links'", `from '${new URL('../utils/site-links.ts', import.meta.url).href}'`)
    .replace("import ProjectGalleryImage from './ProjectGalleryImage.vue'", 'const ProjectGalleryImage = {}')
    .replace("import ProjectDescription from './ProjectDescription.vue'", 'const ProjectDescription = {}')
    .replace("import ProjectTagFilter from './ProjectTagFilter.vue'", 'const ProjectTagFilter = {}')
  const { default: Projects, getCopiedProjectLink } = await import(
    `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  )
  Projects.render = () => null
  const originals = { document: globalThis.document, window: globalThis.window, matchMedia: globalThis.matchMedia }
  const classList = { toggle() {}, remove() {} }
  globalThis.document = { hidden: false, body: { classList }, addEventListener() {}, removeEventListener() {} }
  globalThis.window = { location: { origin: 'https://yexe.net' }, addEventListener() {}, removeEventListener() {} }
  globalThis.matchMedia = () => ({ matches: false })
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  const renderer = createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
    parentNode: () => null,
    nextSibling: () => null,
    createElement: () => ({}),
    createText: () => ({}),
    setText() {},
    setElementText() {},
    patchProp() {},
  })
  let instance
  const projectList = ref(null)
  const app = renderer.createApp({
    render: () =>
      h(Projects, {
        projects: projectList.value,
        status: 'idle',
        ref: (value) => {
          instance = value
        },
      }),
  })
  app.provide('registerThemeTrigger', () => {})
  app.mount({})
  t.after(() => {
    app.unmount()
    Object.assign(globalThis, originals)
  })
  const state = () => instance.$.setupState
  await t.test('projects without attachments use their GitHub social preview, while attachments stay first', () => {
    const project = {
      id: 50,
      slug: 'AniCome',
      title: 'AniCome',
      repo: 'AniCome',
      galleryMode: 'github',
      images: [],
      updatedLabel: '2026-10-18',
      updatedAt: '2026-10-18',
      tags: [],
    }
    assert.deepEqual(state().projectImages(project), ['https://opengraph.githubassets.com/2026-10-18/y-exe/AniCome'])
    state().projectDetails[50] = {
      shields: [],
      commitTrend: '',
      content: '',
      contentLoaded: false,
      repo: { pushed_at: '2026-10-18T00:00:00Z' },
    }
    const preview = 'https://opengraph.githubassets.com/2026-10-18T00%3A00%3A00Z/y-exe/AniCome'
    assert.deepEqual(state().projectImages(project), [preview])
    assert.equal(state().projectThumbnail(project), preview)
    assert.deepEqual(
      state().projectImages({
        id: 51,
        slug: 'image-to-url',
        title: 'image-to-url',
        repo: 'image-to-url',
        galleryMode: 'github',
        images: [],
        updatedLabel: '',
        updatedAt: '',
        tags: [],
      }),
      ['https://opengraph.githubassets.com/1/y-exe/image-to-url'],
    )
    assert.deepEqual(
      state().projectImages({
        id: 52,
        slug: 'sites',
        title: 'sites',
        repo: 'sites',
        galleryMode: 'custom',
        images: [1, 2, 3, 4].map((index) => `/project/sites/${index}.png`),
        updatedLabel: '',
        updatedAt: '',
        tags: [],
      }),
      [1, 2, 3, 4].map((index) => `/project/sites/${index}.png`),
    )
  })
  const advance = async (ms) => {
    t.mock.timers.tick(ms)
    await nextTick()
  }
  state().selectedProject = {
    id: 1,
    slug: 'sites',
    title: 'sites',
    readmeSource: 'none',
    galleryMode: 'custom',
    images: ['/one.png', '/two.png'],
    tags: [],
    links: [],
    repo: '',
  }
  await nextTick()
  await advance(8000)
  assert.equal(state().currentProjectImageIndex, 0)
  state().galleryImageBusy = false
  await nextTick()
  await advance(3999)
  assert.equal(state().currentProjectImageIndex, 0)
  await advance(1)
  assert.equal(state().currentProjectImageIndex, 1)
  assert.equal(state().galleryImageBusy, true)
  await advance(12000)
  assert.equal(state().currentProjectImageIndex, 1)
  state().galleryImageBusy = false
  await nextTick()
  await advance(3999)
  assert.equal(state().currentProjectImageIndex, 1)
  await advance(1)
  assert.equal(state().currentProjectImageIndex, 0)
  state().galleryImageBusy = false
  await nextTick()
  state().interactWithCarousel(true)
  await advance(8000)
  assert.equal(state().currentProjectImageIndex, 0)
  state().interactWithCarousel(false)
  await advance(4000)
  assert.equal(state().currentProjectImageIndex, 1)
  state().toggleCarousel()
  state().galleryImageBusy = false
  await nextTick()
  await advance(8000)
  assert.equal(state().currentProjectImageIndex, 1)
  state().toggleCarousel()
  await advance(4000)
  assert.equal(state().currentProjectImageIndex, 0)
  state().galleryImageBusy = false
  await nextTick()
  state().isImageViewerOpen = true
  await nextTick()
  await advance(8000)
  assert.equal(state().currentProjectImageIndex, 0)
  state().isImageViewerOpen = false
  await nextTick()
  await advance(4000)
  assert.equal(state().currentProjectImageIndex, 1)
  await t.test('sharing copies the currently selected project and a URL that can reopen it', async () => {
    state().selectedProject = { id: 2, slug: 'DiscordWebBotClient', readmeSource: 'none' }
    await nextTick()
    await state().copyProjectLink()
    assert.equal(getCopiedProjectLink(), 'https://yexe.net/project/DiscordWebBotClient')
    assert.equal(state().projectLinkCopied, true)
    state().selectedProject = { id: 3, slug: 'different-project', readmeSource: 'none' }
    await nextTick()
    assert.equal(state().projectLinkCopied, false)
    await state().copyProjectLink()
    assert.equal(getCopiedProjectLink(), 'https://yexe.net/project/different-project')
  })

  await t.test('tag filtering and reopening project details reset the gallery and preserve return focus', async () => {
    const repos = [
      { id: 10, slug: 'first', title: 'first', tags: ['web'], readmeSource: 'none' },
      { id: 11, slug: 'middle', title: 'middle', tags: ['discord'], readmeSource: 'none' },
      { id: 12, slug: 'last', title: 'last', tags: ['web'], readmeSource: 'none' },
    ]
    projectList.value = repos
    state().selectedProject = repos[0]
    const origin = Object.freeze({})
    state().projectReturnFocus = origin
    await nextTick()
    state().currentProjectImageIndex = 3
    state().isImageViewerOpen = true
    await nextTick()
    state().closeProject()
    await nextTick()
    state().selectedProject = repos[1]
    await nextTick()
    assert.equal(state().selectedProject.id, 11)
    assert.equal(state().currentProjectImageIndex, 0)
    assert.equal(state().isImageViewerOpen, false)
    assert.equal(state().projectReturnFocus, origin)
    state().selectedTag = 'web'
    await nextTick()
    assert.deepEqual(
      state().filteredProjects.map((repo) => repo.id),
      [10, 12],
    )
    state().closeProject()
    await nextTick()
    assert.equal(state().selectedProject, null)
  })
})
