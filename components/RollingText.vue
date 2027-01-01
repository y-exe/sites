<script setup lang="ts">
// オドメーター風ロール: 変わった文字が下から入って上へ抜ける (フェードなし)
// 変化した最初の桁を起点に、右の桁へ少し遅れて連鎖する
const props = defineProps<{ text: string }>()
const chars = computed(() => [...props.text])
const waveStart = ref(0)
watch(
  () => props.text,
  (next, prev) => {
    const n = [...next]
    const p = prev === undefined ? [] : [...prev]
    let start = 0
    while (start < n.length && start < p.length && n[start] === p[start]) start++
    waveStart.value = start
  },
)
</script>
<template>
  <span class="roll-text" aria-hidden="true"><span v-for="(ch, i) in chars" :key="i" class="roll-slot" :style="{ '--roll-delay': `${Math.max(0, i - waveStart) * 30}ms` }"><Transition name="roll"><span :key="ch">{{ ch }}</span></Transition></span></span>
</template>
