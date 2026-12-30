<template>
  <div class="integration-layout">
    <RouterLink v-if="$route.name !== 'Integrations'" to="/integrations">
      <Icon name="back" /> {{ t('integrations.title') }}
    </RouterLink>
    <RouterView />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Icon from '@/components/ui/Icon.vue'
const { t } = useI18n()
</script>

<style scoped>
.integration-layout > a {
  display:inline-flex; align-items:center; gap:8px; padding:12px clamp(16px,3vw,34px);
  color:var(--accent2); text-decoration:none; font-size:14px; font-weight:600;
}
.integration-layout > a:hover { text-decoration:underline; }
</style>
