import tailwindcss from '@tailwindcss/vite'
import { contactDestinations } from './utils/site-links'
import { fetchProjects } from './server/utils/projects-source'

export default defineNuxtConfig({
  hooks: {
    'pages:extend'(pages) {
      const index = pages.find((page) => page.path === '/')
      if (!index?.file) return
      pages.push(
        { name: 'project', path: '/project', file: index.file },
        { name: 'project-detail', path: '/project/:project', file: index.file },
        { name: 'about', path: '/about', file: index.file },
      )
    },
    // クローラーは router.push リンクを追えないため、公開プロジェクトの
    // 詳細ページと OG 画像を明示的に prerender する。
    async 'nitro:build:before'(nitro) {
      for (const project of await fetchProjects()) {
        nitro.options.prerender.routes.push(`/project/${project.slug}`, `/project/${project.slug}/og.png`)
      }
    },
  },
  compatibilityDate: '2024-04-03',
  runtimeConfig: {
    githubToken: process.env.GITHUB_TOKEN,
    spotifyClientId: process.env.SPOTIFY_CLIENT_ID || '',
    spotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET || '',
    spotifyRefreshToken: process.env.SPOTIFY_REFRESH_TOKEN || '',
    public: {
      gaId: process.env.GA_ID || process.env.NUXT_PUBLIC_GA_ID || '',
    },
  },
  nitro: {
    prerender: {
      ignore: [...Object.keys(contactDestinations), /^\/project\/[^/]+\/website(?:\/|$)/],
      routes: ['/sitemap.xml', '/admin'],
    },
    output: {
      publicDir: 'dist',
    },
    // dev では本番の /media をプロキシする
    devProxy: {
      '/media': {
        target: 'https://yexe.net/media',
        changeOrigin: true,
      },
    },
  },
  devtools: { enabled: false },
  experimental: {
    appManifest: false,
  },

  modules: ['@nuxt/image', '@vueuse/nuxt'],

  css: ['~/assets/css/style.css', '~/assets/css/refinements.css'],

  app: {
    head: {
      htmlAttrs: { lang: 'ja' },
      script: [
        {
          innerHTML: `(function(){var t;try{t=localStorage.getItem('theme')}catch(e){}var d=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark-mode',d);document.documentElement.style.colorScheme=d?'dark':'light';var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=d?'#121212':'#ffffff'})()`,
        },
      ],
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'theme-color', content: '#ffffff' },
        { name: 'author', content: 'y_exe' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:site', content: '@y__exe' },
      ],
      link: [
        { rel: 'icon', type: 'image/webp', href: '/icon.webp' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Inter:wght@500;700&family=Montserrat:wght@500;600;700&family=Orbitron:wght@400;700&family=Zen+Maru+Gothic:wght@400;700;900&family=Noto+Sans+JP:wght@400;500;700&display=swap',
        },
        { rel: 'preconnect', href: 'https://cdnjs.cloudflare.com' },
        { rel: 'stylesheet', href: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css' },
        { rel: 'preconnect', href: 'https://cdn.jsdelivr.net' },
        { rel: 'stylesheet', href: 'https://cdn.jsdelivr.net/gh/devicons/devicon@v2.18.0/devicon.min.css' },
      ],
    },
  },

  vite: {
    plugins: [tailwindcss()],
    server: {
      allowedHosts: ['home.yexe.xyz'],
    },
  },
})
