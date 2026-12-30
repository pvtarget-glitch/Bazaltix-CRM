<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BzButton from '@/foundation/BzButton.vue'
import Icon from './Icon.vue'

const { t } = useI18n()
const root = document.documentElement
const light = ref(root.dataset.theme === 'light')
function toggle() {
  light.value = !light.value
  root.dataset.theme = light.value ? 'light' : 'dark'
  try { localStorage.setItem('bazaltix.crm.theme', root.dataset.theme) }
  catch { /* The current tab still works without storage. */ }
}
</script>

<template>
  <BzButton class="theme-switch" @click="toggle" :title="t(light ? 'theme.dark' : 'theme.light')">
    <Icon :name="light ? 'moon' : 'sun'" />
    {{ t(light ? 'theme.dark' : 'theme.light') }}
  </BzButton>
</template>

<style scoped>
.theme-switch { display:flex; align-items:center; justify-content:center; gap:9px; font-size:14px; }
.theme-switch:hover { background:var(--bz-tint); }
</style>
