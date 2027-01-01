<script setup lang="ts">
const copyrightYears = '2024-2027'
const { copy } = useSiteToast()
const copied = ref(false)
let resetTimer: ReturnType<typeof setTimeout> | undefined
const copySite = async () => {
  copied.value = await copy('https://yexe.net/', 'サイトのURLをコピーしました')
  clearTimeout(resetTimer)
  resetTimer = setTimeout(() => {
    copied.value = false
  }, 1800)
}
onUnmounted(() => {
  clearTimeout(resetTimer)
})
</script>

<template>
  <footer class="footer site-footer">
    <div class="footer-brand" v-reveal><p class="footer-logo">yexe.net</p><button class="icon-button" type="button" :aria-label="copied ? 'コピーしました' : 'サイトのURLをコピー'" :data-tooltip="copied ? 'コピーしました' : 'サイトのURLをコピー'" @click="copySite"><SiteIcon :name="copied ? 'check' : 'copy'" :size="17"/></button></div>
    <div class="footer-copyright-line" v-reveal><p class="footer-copyright">Copyright © {{ copyrightYears }} yexe</p></div>
  </footer>
</template>
